import { useEffect, useRef, useState } from 'react';
import type {
    ChangeEvent,
    DragEvent as ReactDragEvent,
    FormEvent,
    PointerEvent as ReactPointerEvent,
} from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
    Check,
    PanelRightClose,
    PanelRightOpen,
    Pencil,
    Plus,
    Trash2,
    X,
} from 'lucide-react';
import { Modal } from '../components/Modal';
import { WorkspaceToolbar } from '../components/WorkspaceToolBar';
import type { Tool } from '../components/WorkspaceToolBar';
import { useAuth } from '../context/useAuth';
import { API_BASE_URL, authHeaders, extractErrorMessage } from '../lib/api';
import './Workspace.css';

// ====TYPES====

// media
type MediaItem = {
    id: string;
    media_type: 'image' | 'document';
    filename: string;
    content_type: string;
    size_bytes: number;
};

// pin
type Pin = {
    id: string;
    item_type: 'media' | 'note';
    x: number;
    y: number;
    media_id: string | null;
    note_content: string | null;
    placed: boolean;
    width: number;
    height: number;
};

// resizing
type ResizeStart = {
    pinId: string;
    pointerX: number;
    pointerY: number;
    width: number;
    height: number;
    initialX: number;
    initialY: number;
    latestX: number;
    latestY: number;
    latestWidth: number;
    latestHeight: number;
};

// drawing, a stroke is a list of points to make a line
type Point = { x: number; y: number };
type Stroke = { id: string; points: Point[] };

// each quick note has an id from the database as well as its saved text
type QuickNote = {
    id: number;
    text: string;
};

// =======CONSTANTS AND HELPERS========

const MIN_PIN_WIDTH = 120;
const MIN_PIN_HEIGHT = 80;

const DEFAULT_PIN_WIDTH = 185;
const DEFAULT_PIN_HEIGHT = 130;

const TOOL_HINTS: Record<Exclude<Tool, null>, string> = {
    edit: 'Edit mode — click any pin to edit',
    delete: 'Delete mode — click any pin to delete',
    draw: 'Draw mode — drag anywhere on the board to sketch',
    erase: 'Erase mode — click or drag over mark-ups to remove',
    ocr: 'OCR mode — click an image or PDF pin to extract text',
};

// keeps pin positions and dimensions within bounds
const clamp = (value: number, min: number, max: number) =>
    Math.min(Math.max(value, min), max);

// =====WORKSPACE COMPONENT======
export function Workspace() {
    // routing and auth
    const { workspaceId } = useParams<{ workspaceId: string }>();
    const navigate = useNavigate();
    const { token } = useAuth();

    // workspace state
    const [workspaceName, setWorkspaceName] = useState('Workspace');
    const [workspaceLoading, setWorkspaceLoading] = useState(() =>
        Boolean(workspaceId && token)
    );
    const [workspaceError, setWorkspaceError] = useState<string | null>(null);
    const [isRenamingBoard, setIsRenamingBoard] = useState(false);
    const [boardNameDraft, setBoardNameDraft] = useState('');
    const [isSavingBoardName, setIsSavingBoardName] = useState(false);

    // side menu state
    const [isSideMenuOpen, setIsSideMenuOpen] = useState(false);

    // ======PIN STATE=========
    const [pins, setPins] = useState<Pin[]>([]);
    const [selectedPinId, setSelectedPinId] = useState<string | null>(null);
    const [activeTool, setactiveTool] = useState<Tool>(null);
    const boardRef = useRef<HTMLDivElement>(null);

    // adding/editing/deleting a pin
    const [newPinType, setNewPinType] = useState<'note' | 'media'>('note');
    const [newPinMediaId, setNewPinMediaId] = useState('');
    const [newPinNote, setNewPinNote] = useState('');
    const [isAddPinOpen, setIsAddPinOpen] = useState(false);
    const [isEditingPin, setIsEditingPin] = useState(false);
    const [isSavingPin, setIsSavingPin] = useState(false);
    const [deletingPin, setDeletingPin] = useState<Pin | null>(null);
    const [isDeletingPin, setIsDeletingPin] = useState(false);

    // sizing pins
    const [resizingPinId, setResizingPinId] = useState<string | null>(null);
    const resizeStartRef = useRef<ResizeStart | null>(null);

    // =======MEDIA STATE=========
    const [mediaItems, setMediaItems] = useState<MediaItem[]>([]);
    const [isUploading, setIsUploading] = useState<boolean>(false);
    const [uploadError, setUploadError] = useState<string | null>(null);
    const [mediaLoading, setMediaLoading] = useState<boolean>(() => Boolean(token));
    const [mediaError, setMediaError] = useState<string | null>(null);

    // =======QUICKNOTES STATE==========
    const [quickNotes, setQuickNotes] = useState<QuickNote[]>([]);
    const [quickNotesLoading, setQuickNotesLoading] = useState<boolean>(() =>
        Boolean(workspaceId && token)
    );
    const [quickNotesError, setQuickNotesError] = useState<string | null>(null);
    const [quickNoteStatus, setQuickNoteStatus] = useState<string | null>(null);

    // ======DRAWING STATE=========
    const [strokes, setStrokes] = useState<Stroke[]>([]); // finished lines
    const [currentStroke, setCurrentStroke] = useState<Point[] | null>(null); // currently drawn line

    // =======OCR STATE===========
    const [isExtracting, setIsExtracting] = useState(false);

    const boardPins = pins.filter((pin) => pin.placed);
    const menuPins = pins.filter((pin) => !pin.placed);
    const canAddPin =
        newPinType === 'note' ? newPinNote.trim() !== '' : newPinMediaId !== '';
    const allStrokes: Stroke[] = currentStroke
        ? [...strokes, { id: 'current', points: currentStroke }]
        : strokes;

    // ========KEYBOARD SHORTCUTS=========
    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key !== 'Escape') return;
            if (deletingPin && !isDeletingPin) {
                setDeletingPin(null);
                return;
            }
            if (isAddPinOpen && !isSavingPin) {
                setIsAddPinOpen(false);
                setIsEditingPin(false);
                setSelectedPinId(null);
                setNewPinNote('');
                setNewPinMediaId('');
                setUploadError(null);
                return;
            }
            if (isRenamingBoard && !isSavingBoardName) {
                setIsRenamingBoard(false);
                return;
            }
            if (activeTool !== null) {
                setactiveTool(null);
            }
        };

        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [
        activeTool,
        deletingPin,
        isAddPinOpen,
        isDeletingPin,
        isRenamingBoard,
        isSavingBoardName,
        isSavingPin,
    ]);

    // ========LOADING EFFECTS=========
    // loads workspace name, pins, and saved drawings
    useEffect(() => {
        if (!workspaceId) {
            navigate('/');
            return;
        }
        if (!token) {
            return;
        }

        const controller = new AbortController();

        const loadWorkspace = async () => {
            try {
                const response = await fetch(`${API_BASE_URL}/workspaces/${workspaceId}`, {
                    method: 'GET',
                    headers: authHeaders(token),
                    signal: controller.signal,
                });
                const data = await response.json().catch(() => null);

                if (!response.ok) {
                    setWorkspaceError(
                        extractErrorMessage(
                            data,
                            'Failed to load workspace. Please try again.'
                        )
                    );
                    return;
                }

                if (data) {
                    setWorkspaceName(data.name ?? 'Workspace');
                    setPins(Array.isArray(data.pins) ? data.pins : []);
                    setStrokes(Array.isArray(data.strokes) ? data.strokes : []);
                    setWorkspaceError(null);
                }
            } catch {
                if (controller.signal.aborted) return;
                setWorkspaceError('Failed to load workspace. Please try again.');
            } finally {
                if (!controller.signal.aborted) {
                    setWorkspaceLoading(false);
                }
            }
        };

        loadWorkspace();

        return () => {
            controller.abort();
        };
    }, [workspaceId, token, navigate]);

    // load saved quick notes when workspace first opens
    useEffect(() => {
        if (!workspaceId || !token) return;

        const controller = new AbortController();

        const fetchQuickNotes = async () => {
            try {
                const response = await fetch(
                    `${API_BASE_URL}/workspaces/${workspaceId}/quick-notes`,
                    {
                        headers: authHeaders(token),
                        signal: controller.signal,
                    }
                );
                const data = await response.json().catch(() => null);
                if (!response.ok) {
                    throw new Error(
                        extractErrorMessage(data, 'Failed to fetch Quick Notes.')
                    );
                }
                setQuickNotes(Array.isArray(data) ? data : []);
                setQuickNotesError(null);
            } catch (err) {
                if (controller.signal.aborted) return;
                setQuickNotesError(
                    err instanceof Error ? err.message : 'Failed to load Quick Notes.'
                );
            } finally {
                if (!controller.signal.aborted) {
                    setQuickNotesLoading(false);
                }
            }
        };

        fetchQuickNotes();

        return () => {
            controller.abort();
        };
    }, [workspaceId, token]);

    // load media files for authenticated user
    useEffect(() => {
        if (!token) return;

        const controller = new AbortController();

        const fetchMedia = async () => {
            try {
                const response = await fetch(`${API_BASE_URL}/media`, {
                    headers: authHeaders(token),
                    signal: controller.signal,
                });
                const data = await response.json().catch(() => null);
                if (!response.ok) {
                    throw new Error(
                        extractErrorMessage(data, 'Failed to load uploaded files.')
                    );
                }
                setMediaItems(Array.isArray(data) ? data : []);
                setMediaError(null);
            } catch (err) {
                if (controller.signal.aborted) return;
                setMediaError(
                    err instanceof Error ? err.message : 'Failed to load uploaded files.'
                );
            } finally {
                if (!controller.signal.aborted) {
                    setMediaLoading(false);
                }
            }
        };

        fetchMedia();

        return () => {
            controller.abort();
        };
    }, [token]);

    // ======BOARD TITLE ACTIONS==========
    const startRenamingBoard = () => {
        setBoardNameDraft(workspaceName);
        setIsRenamingBoard(true);
    };

    const handleSaveBoardName = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!workspaceId || !token || isSavingBoardName) return;

        const trimmed = boardNameDraft.trim();
        if (!trimmed) {
            setWorkspaceError('Board name cannot be blank.');
            return;
        }
        if (trimmed === workspaceName) {
            setIsRenamingBoard(false);
            return;
        }

        setIsSavingBoardName(true);
        setWorkspaceError(null);
        try {
            const response = await fetch(`${API_BASE_URL}/workspaces/${workspaceId}`, {
                method: 'PATCH',
                headers: authHeaders(token, { 'Content-Type': 'application/json' }),
                body: JSON.stringify({ name: trimmed }),
            });
            const data = await response.json().catch(() => null);
            if (!response.ok) {
                setWorkspaceError(
                    extractErrorMessage(data, 'Failed to rename board. Please try again.')
                );
                return;
            }
            setWorkspaceName(data?.name ?? trimmed);
            setIsRenamingBoard(false);
        } catch {
            setWorkspaceError('Failed to rename board. Please try again.');
        } finally {
            setIsSavingBoardName(false);
        }
    };

    // ======QUICK NOTES ACTIONS==========

    // creates a blank quick note and adds it to the array
    const addQuickNote = async () => {
        if (!workspaceId || !token) return;
        setQuickNotesError(null);
        setQuickNoteStatus(null);
        try {
            const response = await fetch(
                `${API_BASE_URL}/workspaces/${workspaceId}/quick-notes`,
                {
                    method: 'POST',
                    headers: authHeaders(token, { 'Content-Type': 'application/json' }),
                    body: JSON.stringify({ text: '' }),
                }
            );
            const data = await response.json().catch(() => null);
            if (!response.ok) {
                setQuickNotesError(
                    extractErrorMessage(data, 'Unable to create Quick Note.')
                );
                return;
            }
            setQuickNotes((previousNotes) => [...previousNotes, data]);
        } catch {
            setQuickNotesError('Unable to create Quick Note.');
        }
    };

    // updates note on the page as client types into the textarea
    const updateQuickNote = (id: number, newText: string) => {
        setQuickNoteStatus(null);
        setQuickNotes((previousNotes) =>
            previousNotes.map((note) =>
                note.id === id ? { ...note, text: newText } : note
            )
        );
    };

    // saves the edited note to db after user leaves textarea
    const saveQuickNote = async (id: number, text: string) => {
        if (!token) return;
        setQuickNotesError(null);
        setQuickNoteStatus('Saving...');
        try {
            const response = await fetch(`${API_BASE_URL}/quick-notes/${id}`, {
                method: 'PUT',
                headers: authHeaders(token, { 'Content-Type': 'application/json' }),
                body: JSON.stringify({ text }),
            });
            const data = await response.json().catch(() => null);
            if (!response.ok) {
                setQuickNoteStatus(null);
                setQuickNotesError(
                    extractErrorMessage(data, 'Failed to save Quick Note.')
                );
                return;
            }
            setQuickNoteStatus('Saved');
        } catch {
            setQuickNoteStatus(null);
            setQuickNotesError('Failed to save Quick Note.');
        }
    };

    // deletes from both db and page the selected note
    const deleteQuickNote = async (id: number) => {
        if (!token) return;
        setQuickNotesError(null);
        setQuickNoteStatus(null);
        try {
            const response = await fetch(`${API_BASE_URL}/quick-notes/${id}`, {
                method: 'DELETE',
                headers: authHeaders(token),
            });
            const data = await response.json().catch(() => null);
            if (response.ok) {
                setQuickNotes((previousNotes) =>
                    previousNotes.filter((note) => note.id !== id)
                );
            } else {
                setQuickNotesError(
                    extractErrorMessage(data, 'Failed to delete Quick Note.')
                );
            }
        } catch {
            setQuickNotesError('Failed to delete Quick Note.');
        }
    };

    // ==========PIN CONTENT RENDERING==========
    // shows the tiny previews of the pin within the tray or full content on board
    const renderPinContent = (pin: Pin, showDoc: boolean) => {
        if (pin.item_type === 'note') {
            return <p className="pin-note">{pin.note_content}</p>;
        }

        const mediaItem = mediaItems.find((item) => item.id === pin.media_id);

        if (!mediaItem) {
            return <div className="pin-media pin-media-missing">Media not found</div>;
        }

        if (mediaItem.media_type === 'image') {
            return (
                <div className="pin-media">
                    <img
                        src={`${API_BASE_URL}/media/${mediaItem.id}`}
                        alt={mediaItem.filename}
                        className="pin-image"
                        draggable={false}
                    />
                </div>
            );
        }

        const canShowInPin =
            mediaItem.content_type === 'application/pdf' ||
            mediaItem.content_type === 'text/plain';

        if (showDoc && canShowInPin) {
            return (
                <div className="pin-document">
                    <div className="pin-document-name" draggable={false}>
                        {mediaItem.filename}
                    </div>
                    <iframe
                        src={`${API_BASE_URL}/media/${mediaItem.id}`}
                        title={mediaItem.filename}
                    />
                </div>
            );
        }

        if (showDoc) {
            return (
                <div className="pin-media pin-doc-fallback">
                    <strong>{mediaItem.filename}</strong>
                    <div>
                        <a
                            href={`${API_BASE_URL}/media/${mediaItem.id}`}
                            target="_blank"
                            rel="noreferrer"
                            draggable={false}
                        >
                            Open File
                        </a>
                    </div>
                </div>
            );
        }

        return (
            <div className="pin-media pin-doc-fallback">
                <strong>{mediaItem.filename}</strong>
                <span className="pin-media-type-badge">{mediaItem.media_type}</span>
            </div>
        );
    };

    // ========PIN CREATION, MEDIA UPLOAD, EDITING========
    const openAddPin = () => {
        setIsEditingPin(false);
        setSelectedPinId(null);

        setNewPinType('note');
        setNewPinNote('');
        setNewPinMediaId('');
        setUploadError(null);

        setIsAddPinOpen(true);
    };

    const closePinMenu = () => {
        if (isSavingPin) return;
        setIsAddPinOpen(false);
        setIsEditingPin(false);
        setSelectedPinId(null);

        setNewPinNote('');
        setNewPinMediaId('');
        setUploadError(null);
    };

    const handleAddPin = async () => {
        if (!workspaceId || !token || isSavingPin) {
            return;
        }
        setIsSavingPin(true);
        setWorkspaceError(null);
        try {
            const response = await fetch(`${API_BASE_URL}/workspaces/${workspaceId}/pins`, {
                method: 'POST',
                headers: authHeaders(token, { 'Content-Type': 'application/json' }),
                body: JSON.stringify({
                    item_type: newPinType,
                    x: 0,
                    y: 0,
                    placed: false,
                    width: DEFAULT_PIN_WIDTH,
                    height: DEFAULT_PIN_HEIGHT,
                    media_id: newPinType === 'media' ? newPinMediaId : null,
                    note_content: newPinType === 'note' ? newPinNote : null,
                }),
            });
            const data = await response.json().catch(() => null);
            if (!response.ok) {
                setWorkspaceError(
                    extractErrorMessage(data, 'Failed to create pin. Please try again.')
                );
                return;
            }
            if (data) {
                setPins((prev) => [...prev, data]);
            }
            setIsSideMenuOpen(true);
            setIsAddPinOpen(false);
            setIsEditingPin(false);
            setSelectedPinId(null);
            setNewPinNote('');
            setNewPinMediaId('');
            setUploadError(null);
        } catch {
            setWorkspaceError('Failed to create pin. Please try again.');
        } finally {
            setIsSavingPin(false);
        }
    };

    const handleMediaChosen = async (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file || !token) return;

        setIsUploading(true);
        setUploadError(null);

        const formData = new FormData();
        formData.append('file', file);

        try {
            const response = await fetch(`${API_BASE_URL}/media`, {
                method: 'POST',
                headers: authHeaders(token),
                body: formData,
            });

            const data = await response.json().catch(() => null);

            if (!response.ok) {
                setUploadError(
                    extractErrorMessage(data, 'Unable to upload file. Please try again.')
                );
                return;
            }

            setMediaItems((previousItems) => [data, ...previousItems]);
            setNewPinMediaId(data.id);
        } catch {
            setUploadError('Unable to upload file. Please check your connection.');
        } finally {
            setIsUploading(false);
            event.target.value = '';
        }
    };

    const handleEditPin = (pinId: string) => {
        const pin = pins.find((item) => item.id === pinId);
        if (!pin) return;

        setNewPinType(pin.item_type);
        setNewPinNote(pin.note_content ?? '');
        setNewPinMediaId(pin.media_id ?? '');

        setIsEditingPin(true);
        setIsAddPinOpen(true);
        setSelectedPinId(pinId);
    };

    const handleSavePin = async () => {
        if (!selectedPinId || !canAddPin || !token || isSavingPin) return;
        setIsSavingPin(true);
        setWorkspaceError(null);
        try {
            const response = await fetch(`${API_BASE_URL}/pins/${selectedPinId}`, {
                method: 'PATCH',
                headers: authHeaders(token, { 'Content-Type': 'application/json' }),
                body: JSON.stringify({
                    item_type: newPinType,
                    note_content: newPinType === 'note' ? newPinNote : null,
                    media_id: newPinType === 'media' ? newPinMediaId : null,
                }),
            });
            const data = await response.json().catch(() => null);
            if (!response.ok) {
                setWorkspaceError(
                    extractErrorMessage(data, 'Failed to update pin. Please try again.')
                );
                return;
            }
            if (data) {
                setPins((previousPins) =>
                    previousPins.map((pin) => (pin.id === selectedPinId ? data : pin))
                );
            }

            setIsAddPinOpen(false);
            setIsEditingPin(false);
            setSelectedPinId(null);
            setNewPinNote('');
            setNewPinMediaId('');
            setUploadError(null);
        } catch {
            setWorkspaceError('Failed to update pin. Please try again.');
        } finally {
            setIsSavingPin(false);
        }
    };

    const confirmDeletePin = async () => {
        if (!deletingPin || !token || isDeletingPin) return;

        setIsDeletingPin(true);
        setWorkspaceError(null);
        const pinId = deletingPin.id;

        try {
            const response = await fetch(`${API_BASE_URL}/pins/${pinId}`, {
                method: 'DELETE',
                headers: authHeaders(token),
            });
            if (!response.ok) {
                const data = await response.json().catch(() => null);
                setWorkspaceError(
                    extractErrorMessage(data, 'Failed to delete pin. Please try again.')
                );
                return;
            }
            setPins((previousPins) => previousPins.filter((item) => item.id !== pinId));
            setSelectedPinId((curr) => (curr === pinId ? null : curr));
            setDeletingPin(null);
        } catch {
            setWorkspaceError('Failed to delete pin. Please try again.');
        } finally {
            setIsDeletingPin(false);
        }
    };

    // ======OCR AND PIN TOOL ACTIONS========

    const handleExtractText = async (pin: Pin) => {
        if (!workspaceId || !token || isExtracting) return;
        if (pin.item_type !== 'media' || !pin.media_id) {
            setWorkspaceError('Please select an image or PDF pin to extract text.');
            return;
        }

        setIsExtracting(true);
        setWorkspaceError(null);

        try {
            const ocrResponse = await fetch(`${API_BASE_URL}/media/${pin.media_id}/ocr`, {
                method: 'POST',
                headers: authHeaders(token),
            });

            const ocrData = await ocrResponse.json().catch(() => null);
            if (!ocrResponse.ok) {
                setWorkspaceError(
                    extractErrorMessage(
                        ocrData,
                        'Failed to extract text. Please try again later.'
                    )
                );
                return;
            }

            const textExtracted = ocrData?.extracted_text;
            if (!textExtracted || !String(textExtracted).trim()) {
                setWorkspaceError(
                    'No text was found in this file. Please try a clearer image or PDF.'
                );
                return;
            }

            const response = await fetch(`${API_BASE_URL}/workspaces/${workspaceId}/pins`, {
                method: 'POST',
                headers: authHeaders(token, { 'Content-Type': 'application/json' }),
                body: JSON.stringify({
                    item_type: 'note',
                    x: pin.x + 20,
                    y: pin.y + 20,
                    placed: true,
                    width: DEFAULT_PIN_WIDTH,
                    height: DEFAULT_PIN_HEIGHT,
                    media_id: null,
                    note_content: textExtracted,
                }),
            });
            const data = await response.json().catch(() => null);
            if (!response.ok) {
                setWorkspaceError(
                    extractErrorMessage(data, 'Failed to create note pin. Please try again.')
                );
                return;
            }
            if (data) {
                setPins((prev) => [...prev, data]);
            }
        } catch {
            setWorkspaceError('Failed to extract text. Please try again later.');
        } finally {
            setIsExtracting(false);
        }
    };

    const handlePinClick = (pinId: string) => {
        const pin = pins.find((item) => item.id === pinId);
        if (!pin) return;

        if (activeTool === 'edit') {
            handleEditPin(pinId);
            setactiveTool(null);
            return;
        }

        if (activeTool === 'delete') {
            setDeletingPin(pin);
            setactiveTool(null);
            return;
        }

        if (activeTool === 'ocr') {
            handleExtractText(pin);
            setactiveTool(null);
            return;
        }
    };

    // =========PIN DRAG AND DROP===========
    const handleDragStart = (event: ReactDragEvent<HTMLDivElement>, pinId: string) => {
        const target = event.target;
        if (target instanceof HTMLElement && target.closest('.pin-size-handle')) {
            event.preventDefault();
            return;
        }

        event.dataTransfer.setData('text/plain', pinId);
        event.dataTransfer.effectAllowed = 'move';
    };

    const handleDragOver = (event: ReactDragEvent<HTMLDivElement>) => {
        event.preventDefault();
    };

    const persistPinLayout = async (pinId: string, updates: Partial<Pin>) => {
        if (!token) return;
        try {
            const response = await fetch(`${API_BASE_URL}/pins/${pinId}`, {
                method: 'PATCH',
                headers: authHeaders(token, { 'Content-Type': 'application/json' }),
                body: JSON.stringify(updates),
            });
            const data = await response.json().catch(() => null);

            if (!response.ok) {
                setWorkspaceError(
                    extractErrorMessage(data, 'Failed to save pin layout. Please try again.')
                );
            }
        } catch {
            setWorkspaceError('Failed to save pin layout. Please try again.');
        }
    };

    const handleBoardDrop = (event: ReactDragEvent<HTMLDivElement>) => {
        event.preventDefault();

        const pinId = event.dataTransfer.getData('text/plain');
        if (!pinId || !boardRef.current) return;

        const pin = pins.find((item) => item.id === pinId);
        if (!pin) return;

        const boardBox = boardRef.current.getBoundingClientRect();

        const maxX = Math.max(0, boardBox.width - pin.width);
        const maxY = Math.max(0, boardBox.height - pin.height);

        const x = clamp(event.clientX - boardBox.left - pin.width / 2, 0, maxX);
        const y = clamp(event.clientY - boardBox.top - pin.height / 2, 0, maxY);

        setPins((previousPins) =>
            previousPins.map((item) =>
                item.id === pinId ? { ...item, placed: true, x, y } : item
            )
        );

        persistPinLayout(pinId, { placed: true, x, y });
    };

    const handleMenuDrop = (event: ReactDragEvent<HTMLElement>) => {
        event.preventDefault();
        const pinId = event.dataTransfer.getData('text/plain');
        if (!pinId) return;

        setPins((previousPins) =>
            previousPins.map((item) =>
                item.id === pinId ? { ...item, placed: false } : item
            )
        );

        persistPinLayout(pinId, { placed: false });
    };

    // =============PIN RESIZING===============
    const handleResizePointerDown = (
        event: ReactPointerEvent<HTMLDivElement>,
        pin: Pin
    ) => {
        event.preventDefault();
        event.stopPropagation();

        if (event.button !== 0) return;

        resizeStartRef.current = {
            pinId: pin.id,
            pointerX: event.clientX,
            pointerY: event.clientY,
            width: pin.width,
            height: pin.height,
            initialX: pin.x,
            initialY: pin.y,
            latestX: pin.x,
            latestY: pin.y,
            latestWidth: pin.width,
            latestHeight: pin.height,
        };

        setResizingPinId(pin.id);
        event.currentTarget.setPointerCapture(event.pointerId);
    };

    const handleResizePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
        const start = resizeStartRef.current;
        if (!start || !boardRef.current) return;

        const deltaX = event.clientX - start.pointerX;
        const deltaY = event.clientY - start.pointerY;

        const boardBox = boardRef.current.getBoundingClientRect();
        const maxWidth = Math.max(MIN_PIN_WIDTH, boardBox.width);
        const maxHeight = Math.max(MIN_PIN_HEIGHT, boardBox.height);

        const newWidth = clamp(start.width + deltaX, MIN_PIN_WIDTH, maxWidth);
        const newHeight = clamp(start.height + deltaY, MIN_PIN_HEIGHT, maxHeight);
        const newX = clamp(start.initialX, 0, Math.max(0, boardBox.width - newWidth));
        const newY = clamp(start.initialY, 0, Math.max(0, boardBox.height - newHeight));

        start.latestWidth = newWidth;
        start.latestHeight = newHeight;
        start.latestX = newX;
        start.latestY = newY;

        setPins((previousPins) =>
            previousPins.map((pin) =>
                pin.id === start.pinId
                    ? {
                          ...pin,
                          width: newWidth,
                          height: newHeight,
                          x: newX,
                          y: newY,
                      }
                    : pin
            )
        );
    };

    const handleResizePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
        const finished = resizeStartRef.current;
        resizeStartRef.current = null;
        setResizingPinId(null);

        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId);
        }

        if (finished) {
            persistPinLayout(finished.pinId, {
                x: finished.latestX,
                y: finished.latestY,
                width: finished.latestWidth,
                height: finished.latestHeight,
            });
        }
    };

    // ===========DRAWING AND ERASING=========
    const getBoardPoint = (event: ReactPointerEvent<SVGSVGElement>): Point | null => {
        if (!boardRef.current) return null;
        const box = boardRef.current.getBoundingClientRect();
        return { x: event.clientX - box.left, y: event.clientY - box.top };
    };

    const handleDrawPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
        if (activeTool !== 'draw') return;
        const point = getBoardPoint(event);
        if (!point) return;
        setCurrentStroke([point]);
        event.currentTarget.setPointerCapture(event.pointerId);
    };

    const handleDrawPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
        if (!currentStroke) return;
        const point = getBoardPoint(event);
        if (!point) return;
        setCurrentStroke((prev) => (prev ? [...prev, point] : prev));
    };

    const handleDrawPointerUp = async () => {
        if (!currentStroke) return;
        const points = currentStroke;
        setCurrentStroke(null);

        if (points.length < 2 || !workspaceId || !token) return;

        try {
            const response = await fetch(
                `${API_BASE_URL}/workspaces/${workspaceId}/strokes`,
                {
                    method: 'POST',
                    headers: authHeaders(token, { 'Content-Type': 'application/json' }),
                    body: JSON.stringify({ points }),
                }
            );
            const data = await response.json().catch(() => null);
            if (!response.ok) {
                setWorkspaceError(
                    extractErrorMessage(data, 'Failed to save drawing.')
                );
                return;
            }
            setStrokes((prev) => [...prev, data]);
        } catch {
            setWorkspaceError('Failed to save drawing.');
        }
    };

    const eraseStroke = async (strokeId: string) => {
        const stroke = strokes.find((s) => s.id === strokeId);
        if (!stroke || !token) return;

        setStrokes((prev) => prev.filter((s) => s.id !== strokeId));

        try {
            const response = await fetch(`${API_BASE_URL}/strokes/${strokeId}`, {
                method: 'DELETE',
                headers: authHeaders(token),
            });

            if (!response.ok && response.status !== 404) {
                setStrokes((prev) => [...prev, stroke]);
                setWorkspaceError('Failed to erase drawing.');
            }
        } catch {
            setStrokes((prev) => [...prev, stroke]);
            setWorkspaceError('Failed to erase drawing.');
        }
    };

    const effectiveLoading = Boolean(workspaceId && token) && workspaceLoading;

    // =========JSX=============
    return (
        <div className="workspace">
            <div
                className={activeTool ? 'board board-tool-active' : 'board'}
                ref={boardRef}
                onDragOver={handleDragOver}
                onDrop={handleBoardDrop}
            >
                {/* floating canvas feedback visible even when side menu is collapsed */}
                {effectiveLoading && (
                    <div className="board-loading-overlay" role="status" aria-live="polite">
                        <div className="board-loading-card">
                            <span className="sift-spinner" aria-hidden="true" />
                            <span>Loading board...</span>
                        </div>
                    </div>
                )}

                <div className="board-toast-stack" aria-live="polite">
                    {isExtracting && (
                        <div className="board-toast board-toast-info" role="status">
                            <span className="sift-spinner" aria-hidden="true" />
                            <span>Extracting text from pin...</span>
                        </div>
                    )}
                    {workspaceError && (
                        <div className="board-toast board-toast-error" role="alert">
                            <span>{workspaceError}</span>
                            <button
                                type="button"
                                className="board-toast-dismiss"
                                onClick={() => setWorkspaceError(null)}
                                aria-label="Dismiss error"
                            >
                                <X size={15} />
                            </button>
                        </div>
                    )}
                </div>

                {/* pin logic for on the board */}
                {boardPins.map((pin) => {
                    let pinClass = 'pin';
                    if (selectedPinId === pin.id) pinClass += ' pin-selected';
                    if (resizingPinId === pin.id) pinClass += ' pin-resizing';
                    if (activeTool === 'edit' || activeTool === 'delete' || activeTool === 'ocr') {
                        pinClass += ' pin-actionable';
                    }

                    return (
                        <div
                            key={pin.id}
                            className={pinClass}
                            style={{
                                left: pin.x,
                                top: pin.y,
                                width: pin.width,
                                height: pin.height,
                            }}
                            draggable
                            onClick={() => handlePinClick(pin.id)}
                            onDragStart={(event) => handleDragStart(event, pin.id)}
                        >
                            {renderPinContent(pin, true)}

                            <div
                                className="pin-size-handle"
                                draggable={false}
                                onPointerDown={(event) => handleResizePointerDown(event, pin)}
                                onPointerMove={handleResizePointerMove}
                                onPointerUp={handleResizePointerUp}
                                onPointerCancel={handleResizePointerUp}
                                onClick={(event) => event.stopPropagation()}
                                onDragStart={(event) => {
                                    event.preventDefault();
                                    event.stopPropagation();
                                }}
                            />
                        </div>
                    );
                })}

                <svg
                    className={`drawing-layer${
                        activeTool === 'draw' ? ' drawing-active' : ''
                    }`}
                    onPointerDown={handleDrawPointerDown}
                    onPointerMove={handleDrawPointerMove}
                    onPointerUp={handleDrawPointerUp}
                    onPointerCancel={handleDrawPointerUp}
                >
                    {allStrokes.map((stroke) => (
                        <g
                            key={stroke.id}
                            className={
                                activeTool === 'erase' ? 'stroke-erase-group' : undefined
                            }
                        >
                            <polyline
                                className="stroke-visible-line"
                                points={stroke.points.map((p) => `${p.x},${p.y}`).join(' ')}
                                fill="none"
                                stroke="#17192c"
                                strokeWidth={3}
                                strokeLinecap="round"
                                strokeLinejoin="round"
                            />
                            {activeTool === 'erase' && (
                                <polyline
                                    points={stroke.points.map((p) => `${p.x},${p.y}`).join(' ')}
                                    fill="none"
                                    stroke="transparent"
                                    strokeWidth={16}
                                    pointerEvents="stroke"
                                    style={{ cursor: 'pointer' }}
                                    onPointerDown={() => eraseStroke(stroke.id)}
                                    onPointerEnter={(event) => {
                                        if (event.buttons === 1) eraseStroke(stroke.id);
                                    }}
                                />
                            )}
                        </g>
                    ))}
                </svg>

                {activeTool && (
                    <div className="tool-hint-pill" role="status">
                        <span>{TOOL_HINTS[activeTool]} • Esc to exit</span>
                        <button
                            type="button"
                            className="tool-hint-close"
                            onClick={() => setactiveTool(null)}
                            aria-label="Exit active tool"
                        >
                            <X size={14} />
                        </button>
                    </div>
                )}

                <WorkspaceToolbar
                    activeTool={activeTool}
                    onToolChange={setactiveTool}
                    canExtractText={false}
                    onExtractText={() => {}}
                    isExtracting={isExtracting}
                />
            </div>

            {/* sliding menu */}
            <aside
                className={`side-menu${isSideMenuOpen ? ' side-menu-open' : ''}`}
                onDragOver={handleDragOver}
                onDrop={handleMenuDrop}
            >
                <button
                    type="button"
                    className="side-menu-toggle"
                    onClick={() => setIsSideMenuOpen(!isSideMenuOpen)}
                    aria-label={isSideMenuOpen ? 'Collapse side panel' : 'Expand side panel'}
                    aria-expanded={isSideMenuOpen}
                    title={isSideMenuOpen ? 'Collapse side panel' : 'Expand side panel'}
                >
                    {isSideMenuOpen ? (
                        <PanelRightClose size={22} />
                    ) : (
                        <PanelRightOpen size={22} />
                    )}
                </button>

                {isSideMenuOpen && (
                    <div className="side-menu-content">
                        <div className="side-board-header">
                            {isRenamingBoard ? (
                                <form
                                    className="side-board-rename-form"
                                    onSubmit={handleSaveBoardName}
                                >
                                    <input
                                        type="text"
                                        className="side-board-rename-input"
                                        aria-label="Board name"
                                        maxLength={120}
                                        autoFocus
                                        value={boardNameDraft}
                                        onChange={(e) => setBoardNameDraft(e.target.value)}
                                        disabled={isSavingBoardName}
                                    />
                                    <button
                                        type="submit"
                                        className="side-icon-btn"
                                        aria-label="Save board name"
                                        disabled={isSavingBoardName}
                                    >
                                        <Check size={16} />
                                    </button>
                                    <button
                                        type="button"
                                        className="side-icon-btn"
                                        aria-label="Cancel rename"
                                        onClick={() => setIsRenamingBoard(false)}
                                        disabled={isSavingBoardName}
                                    >
                                        <X size={16} />
                                    </button>
                                </form>
                            ) : (
                                <>
                                    <h2 className="side-board-title">{workspaceName}</h2>
                                    <button
                                        type="button"
                                        className="side-icon-btn"
                                        onClick={startRenamingBoard}
                                        aria-label="Rename board"
                                        title="Rename board"
                                    >
                                        <Pencil size={15} />
                                    </button>
                                </>
                            )}
                        </div>

                        <section className="pin-management">
                            <h3>Manage Pins</h3>
                            <button
                                type="button"
                                className="add-pin-button"
                                onClick={openAddPin}
                            >
                                <Plus size={16} />
                                <span>Add Pin</span>
                            </button>

                            {selectedPinId && (
                                <p className="pin-selection-info">Pin selected</p>
                            )}
                        </section>

                        <section className="tray-section">
                            <h3>Available Pins</h3>
                            {menuPins.length === 0 ? (
                                <p className="side-muted-text">
                                    No pins in tray. Add one above or drag a pin back here.
                                </p>
                            ) : (
                                <div className="tray">
                                    {menuPins.map((pin) => {
                                        let tileClass = 'tray-tile';
                                        if (selectedPinId === pin.id) {
                                            tileClass += ' pin-selected';
                                        }

                                        return (
                                            <div
                                                key={pin.id}
                                                className={tileClass}
                                                draggable
                                                onClick={() => handlePinClick(pin.id)}
                                                onDragStart={(event) =>
                                                    handleDragStart(event, pin.id)
                                                }
                                            >
                                                {renderPinContent(pin, false)}
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </section>

                        {/* Quick Notes panel */}
                        <section className="quick-notes-section">
                            <div className="quick-notes-header">
                                <h3>Quick Notes</h3>
                                <div className="quick-notes-header-actions">
                                    {quickNoteStatus && (
                                        <span className="quick-notes-status">
                                            {quickNoteStatus}
                                        </span>
                                    )}
                                    <button
                                        type="button"
                                        className="quick-note-add-btn"
                                        onClick={addQuickNote}
                                    >
                                        <Plus size={14} />
                                        <span>Add Note</span>
                                    </button>
                                </div>
                            </div>

                            {quickNotesLoading && (
                                <p className="side-muted-text">Loading Quick Notes...</p>
                            )}
                            {quickNotesError && (
                                <p className="side-error-banner" role="alert">
                                    {quickNotesError}
                                </p>
                            )}
                            {!quickNotesLoading && quickNotes.length === 0 && (
                                <p className="side-muted-text">
                                    No Quick Notes yet. Add one to jot down ideas.
                                </p>
                            )}
                            {!quickNotesLoading && quickNotes.length > 0 && (
                                <div className="quick-notes-list">
                                    {quickNotes.map((note) => (
                                        <div key={note.id} className="quick-note-card">
                                            <textarea
                                                className="quick-note-textarea"
                                                value={note.text}
                                                onChange={(event) =>
                                                    updateQuickNote(
                                                        note.id,
                                                        event.target.value
                                                    )
                                                }
                                                onBlur={(event) =>
                                                    saveQuickNote(
                                                        note.id,
                                                        event.target.value
                                                    )
                                                }
                                                rows={3}
                                                maxLength={5000}
                                                placeholder="Write your Quick Note here..."
                                                aria-label="Quick Note text"
                                            />
                                            <div className="quick-note-footer">
                                                <button
                                                    type="button"
                                                    className="quick-note-delete-btn"
                                                    onClick={() => deleteQuickNote(note.id)}
                                                    aria-label="Delete Quick Note"
                                                >
                                                    <Trash2 size={13} />
                                                    <span>Delete</span>
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </section>
                    </div>
                )}
            </aside>

            {/* add/edit pin modal */}
            {isAddPinOpen && (
                <div
                    className="pin-menu-overlay"
                    role="presentation"
                    onMouseDown={(event) => {
                        if (event.target === event.currentTarget) {
                            closePinMenu();
                        }
                    }}
                >
                    <div
                        className="pin-menu"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="pin-modal-title"
                    >
                        <div className="pin-menu-header">
                            <h2 id="pin-modal-title">
                                {isEditingPin ? 'Edit Pin' : 'Add Pin'}
                            </h2>
                            <button
                                type="button"
                                className="pin-menu-close"
                                onClick={closePinMenu}
                                aria-label="Close pin dialog"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <div className="add-pin-type">
                            <label>
                                <input
                                    type="radio"
                                    name="pin-type"
                                    checked={newPinType === 'note'}
                                    onChange={() => setNewPinType('note')}
                                />
                                Note
                            </label>

                            <label>
                                <input
                                    type="radio"
                                    name="pin-type"
                                    checked={newPinType === 'media'}
                                    onChange={() => setNewPinType('media')}
                                />
                                Media
                            </label>
                        </div>

                        {newPinType === 'note' ? (
                            <textarea
                                value={newPinNote}
                                onChange={(event) => setNewPinNote(event.target.value)}
                                placeholder="Write your pin note..."
                                rows={4}
                                maxLength={10000}
                                autoFocus
                                aria-label="Pin Note"
                            />
                        ) : (
                            <div className="media-section">
                                <label className="media-upload-label">
                                    <span>
                                        {isUploading
                                            ? 'Uploading file...'
                                            : 'Upload image or document (max 15 MB)'}
                                    </span>
                                    <input
                                        type="file"
                                        accept="image/*,.pdf,.txt,.doc,.docx"
                                        onChange={handleMediaChosen}
                                        disabled={isUploading}
                                    />
                                </label>

                                {uploadError && (
                                    <p className="media-error" role="alert">
                                        {uploadError}
                                    </p>
                                )}

                                {mediaLoading && (
                                    <p className="pin-modal-muted">Loading files...</p>
                                )}
                                {mediaError && (
                                    <p className="media-error" role="alert">
                                        {mediaError}
                                    </p>
                                )}
                                {!mediaLoading && !mediaError && mediaItems.length === 0 && (
                                    <p className="pin-modal-muted">
                                        No files yet. Upload one above!
                                    </p>
                                )}
                                {!mediaLoading && !mediaError && mediaItems.length > 0 && (
                                    <ul className="media-picker">
                                        {mediaItems.map((item) => {
                                            let rowClass = 'media-row';
                                            if (item.id === newPinMediaId) {
                                                rowClass += ' media-row-chosen';
                                            }

                                            return (
                                                <li key={item.id}>
                                                    <button
                                                        type="button"
                                                        className={rowClass}
                                                        onClick={() =>
                                                            setNewPinMediaId(item.id)
                                                        }
                                                    >
                                                        <strong>{item.filename}</strong>
                                                        <span>
                                                            {item.media_type} •{' '}
                                                            {(item.size_bytes / 1024).toFixed(
                                                                1
                                                            )}{' '}
                                                            KB
                                                        </span>
                                                    </button>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                )}
                            </div>
                        )}

                        <div className="pin-menu-buttons">
                            <button
                                type="button"
                                className="cancel-button"
                                onClick={closePinMenu}
                                disabled={isSavingPin}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={isEditingPin ? handleSavePin : handleAddPin}
                                disabled={!canAddPin || isSavingPin}
                            >
                                {isSavingPin
                                    ? 'Saving...'
                                    : isEditingPin
                                    ? 'Save Changes'
                                    : 'Add Pin'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <Modal
                isOpen={deletingPin !== null}
                title="Delete Pin"
                onClose={() => {
                    if (!isDeletingPin) setDeletingPin(null);
                }}
            >
                <p className="sift-modal-text">
                    Are you sure you want to delete this{' '}
                    {deletingPin?.item_type === 'note' ? 'note pin' : 'media pin'} from
                    the board?
                </p>
                <div className="sift-modal-actions">
                    <button
                        type="button"
                        className="sift-btn-secondary"
                        onClick={() => setDeletingPin(null)}
                        disabled={isDeletingPin}
                    >
                        Cancel
                    </button>
                    <button
                        type="button"
                        className="sift-btn-danger"
                        onClick={confirmDeletePin}
                        disabled={isDeletingPin}
                    >
                        {isDeletingPin ? 'Deleting...' : 'Delete Pin'}
                    </button>
                </div>
            </Modal>
        </div>
    );
}
