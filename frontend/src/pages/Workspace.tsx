import { useState, useEffect, useRef} from 'react';
import type { ChangeEvent, DragEvent as ReactDragEvent, PointerEvent as ReactPointerEvent} from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { WorkspaceToolbar } from '../components/WorkspaceToolBar';
import type { Tool } from '../components/WorkspaceToolBar'
import { useAuth } from '../context/useAuth';
import { API_BASE_URL } from '../lib/api';
import './Workspace.css';

//====TYPES====

//media
type MediaItem = {
    id: string;
    media_type: 'image' | 'document';
    filename: string;
    content_type: string;
    size_bytes: number;
};

//pin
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

//resizing
type ResizeStart = {
    pinId: string;
    pointerX: number;
    pointerY: number;
    width: number;
    height: number;
};

//drawing, a stroke is a list of points to make a line
type Point = { x: number; y: number };
type Stroke = { id: string; points: Point[] };

// each quick note has an id from the database as well as its saved text
type QuickNote = {
    id: number;
    text: string;
};

//=======CONSTANTS AND HELPERS========

const MIN_PIN_WIDTH = 120;
const MIN_PIN_HEIGHT = 80;

const DEFAULT_PIN_WIDTH = 185;
const DEFAULT_PIN_HEIGHT = 130;

//keeps apin positions and demensions within bounds
const clamp = (value:number, min:number, max:number) =>
    Math.min(Math.max(value, min), max);


const extractErrorMsg = (data: unknown, fallback: string): string => {
    if(
        data !== null && typeof data === "object" &&
        "detail" in data && typeof (data as { detail: unknown }).detail === "string"
    ) {
        return (data as { detail: string }).detail;
    }
    return fallback;
};

//=====WORKSPACE COMPONENT======
export function Workspace() {

    //routing and auth
    const { workspaceId } = useParams<{ workspaceId: string}>();
    const navigate = useNavigate();
    const { token } = useAuth();

    //workspace state
    const [workspaceName, setWorkspaceName] = useState("Workspace");
    const [workspaceLoading, setWorkspaceLoading] = useState(true);
    const [workspaceError, setWorkspaceError] = useState<string|null>(null);

    //side menu state
    const [isSideMenuOpen, setIsSideMenuOpen] = useState(false);

    //======PIN STATE=========
    //stores pins in the available pins menu
    const [pins, setPins] = useState<Pin[]> ([]);
    const[selectedPinId, setSelectedPinId] = useState<string | null>(null);
    const[activeTool, setactiveTool] = useState<Tool>(null);
    const boardRef = useRef<HTMLDivElement>(null);

    //adding/editing a pin
    const [newPinType, setNewPinType] = useState<'note' | 'media'>('note');
    const [newPinMediaId, setNewPinMediaId] = useState('');
    const [newPinNote, setNewPinNote] = useState('');
    const [isAddPinOpen, setIsAddPinOpen] = useState(false);
    const [isEditingPin, setIsEditingPin] = useState(false);

    //sizing pins
    const [resizingPinId, setResizingPinId] = useState<string|null>(null);
    const resizeStartRef = useRef<ResizeStart | null>(null);

    //=======MEDIA STATE=========
    const [mediaItems, setMediaItems] = useState<MediaItem[]>([]);
    const [isUploading, setIsUploading] = useState<boolean>(false);
    const [uploadError, setUploadError] = useState<string | null>(null);
    const [mediaLoading, setMediaLoading] = useState<boolean>(false);
    const [mediaError, setMediaError] = useState<string | null>(null);

    //=======QUICKNOTES STATE==========
    const [quickNotes, setQuickNotes] = useState<QuickNote[]>([]);
    const [quickNotesLoading, setQuickNotesLoading] = useState<boolean>(false);
    const [quickNotesError, setQuickNotesError] = useState<string | null>(null);

    //======DRAWING STATE=========
    const [strokes, setStrokes] = useState<Stroke[]>([]); //finished lines
    const [currentStroke, setCurrentStroke] =useState<Point[] | null> (null); //currently drawn line
    
    //=======OCR STATE===========
    const [isExtracting, setIsExtracting] = useState(false);

    const boardPins = pins.filter((pin) => pin.placed);
    const menuPins = pins.filter((pin) => !pin.placed);
    const canAddPin = newPinType === 'note' ? newPinNote.trim() !== '' : newPinMediaId !== '';
    const allStrokes: Stroke[] = currentStroke
        ? [...strokes, {id: 'current', points: currentStroke}]
        : strokes; 

    //========LOADING EFFECTS=========
    //loads workspace name, pins, and saved drawings
    useEffect(() => {
        if (!workspaceId){
            navigate("/"); // redirect back to the home page
            return;
        }
        if (!token){
            setWorkspaceLoading(false); // cant load if the user isnt logged in
            return;
        }

        const loadWorkspace = async () => {
            setWorkspaceLoading(true);
            setWorkspaceError(null);
            try {
                const response = await fetch(`${API_BASE_URL}/workspaces/${workspaceId}`, {
                    method: "GET",
                    headers: {
                        Authorization: `Bearer ${token}`,
                    },
                });
                const data = await response.json().catch(() => null);

                if(!response.ok){
                    setWorkspaceError(extractErrorMsg(data, "Error: Failed to load workspace. Please try again."));
                    return;
                }

                if(data) {
                    setWorkspaceName(data.name ?? "Workspace");
                    setPins(Array.isArray(data.pins) ? data.pins: []);
                    setStrokes(Array.isArray(data.strokes) ? data.strokes : []);
                }
            } catch {
                    setWorkspaceError("Error: Failed to load workspace. Please try again.");
            } finally {
                setWorkspaceLoading(false);
            }
        };
        loadWorkspace();
    }, [workspaceId, token, navigate]);

    // load saved quick notes when workspace first opens
    useEffect(() => {
        if(!workspaceId || !token) return;
        // collect all quick notes currently stored in the psql db
        const fetchQuickNotes = async () => {
            setQuickNotesLoading(true);
            setQuickNotesError(null);
            try {
                const response = await fetch(`${API_BASE_URL}/workspaces/${workspaceId}/quick-notes`, {
                    headers: {Authorization: `Bearer ${token}`},
                });
                if (!response.ok) {
                    throw new Error('Error: Failed to fetch Quick Notes.');
                }
                const data: QuickNote[] = await response.json();
                // update page w/ notes obtained from the backend
                setQuickNotes(data);
            } catch (error) {
                setQuickNotesError('Error: Failed to load Quick Notes.');
            }
            setQuickNotesLoading(false);
        };
        fetchQuickNotes();
    }, [workspaceId, token]);

    useEffect(() => {
        const fetchMedia = async() => {
            setMediaLoading(true); //to display loading
            setMediaError(null); //clear old errors

            try{
                const response = await fetch(`${API_BASE_URL}/media`); //ask backend
                if(!response.ok){ //if it answers wrong or fails
                    throw new Error('failed to fetch');
                }
                const data: MediaItem[] = await response.json(); //stores into array
                setMediaItems(data); //stores the array
            } catch(error){
                setMediaError('failed to load'); //for previous throw or if theres a server problem
            }
            setMediaLoading(false);
        };
        fetchMedia();
    }, []);//this runs it once when the page appears


    //======QUICK NOTES ACTIONS==========

    // creates a blank quick note and adds it to the array
    const addQuickNote = async () => {
        if(!workspaceId || !token) return;
        const response = await fetch(`${API_BASE_URL}/workspaces/${workspaceId}/quick-notes`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`},
            body: JSON.stringify({ text: '' })
        });
        if (!response.ok) {
            console.log('Error: Unable to create Quick Note.');
            return;
        }
        const newNote: QuickNote = await response.json();
        setQuickNotes((previousNotes) => [...previousNotes, newNote]);
    };

    // updates note on the page as client types into the textarea
    const updateQuickNote = (id: number, newText: string) => {
        setQuickNotes((previousNotes) =>
            previousNotes.map((note) => {
                if (note.id === id) {
                    return { ...note, text: newText };
                }
                return note;
            })
        );
    };

    // saves the edited note to db after user leaves textarea
    const saveQuickNote = async (id: number, text: string) => {
        const response = await fetch(`${API_BASE_URL}/quick-notes/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`},
            body: JSON.stringify({ text: text })
        });
        if (!response.ok) {
            console.log('Error: Failed to save Quick Note.');
        }
    };

    // deletes from both db and page the selected note
    const deleteQuickNote = async (id: number) => {
        const response = await fetch(`${API_BASE_URL}/quick-notes/${id}`, {
            method: 'DELETE',
            headers: {Authorization: `Bearer ${token}`},
        });
        if (response.ok) {
            setQuickNotes((previousNotes) => 
                previousNotes.filter((note) => note.id !== id)
            );
        } else {
            console.log('Error: Failed to delete Quick Note.');
        }
    };

    //==========PIN CONTENT RENDERING==========
    //shows the tiny previews of the pin within the tray
    const renderPinContent = (pin: Pin, showDoc: boolean) => {
        if (pin.item_type === 'note') {
            return <p className="pin-note">{pin.note_content}</p>;
        }

        const mediaItem = mediaItems.find((item) => item.id === pin.media_id);
        
        //if cant find file
        if(!mediaItem){
            return <div className="pin-media">Media not found</div>;
        }

        //part that actually shows image instead of file name
        if(mediaItem.media_type === "image"){
            return(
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

        //displays the documents in the pins on the board, but keeps name in the tray due to sizing
        const canShowInPin=
            mediaItem.content_type === 'application/pdf' ||
            mediaItem.content_type === 'text/plain';
        
        if(showDoc && canShowInPin){
            return(
                <div 
                    className="pin-document">
                    <div 
                        className="pin-document-name"
                        draggable={false}
                    >
                        {mediaItem.filename}</div>
                    <iframe src={`${API_BASE_URL}/media/${mediaItem.id}`} title={mediaItem.filename} />
                </div>
            );
        }

        if(showDoc){
            return(
                <div className="pin-media">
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
        
        //docs display filename
        return(
            <div className="pin-media">
                <strong>{mediaItem.filename}</strong>
                <div>{mediaItem.media_type}</div>
            </div>
        );
    };

    //========PIN CREATION, MEDIA UPLOAD, EDITING========
    //resets form and opens a blank pin window
    const openAddPin = () => {
        setIsEditingPin(false);
        setSelectedPinId(null);

        setNewPinType('note');
        setNewPinNote('');
        setNewPinMediaId('');
        setUploadError(null);

        setIsAddPinOpen(true);
    };

    //closes pin window and clears the form info
    const closePinMenu = () => {
        setIsAddPinOpen(false);
        setIsEditingPin(false);
        setSelectedPinId(null);

        setNewPinNote('');
        setNewPinMediaId('');
        setUploadError(null);
    };

    // signed in user is able to add pin
    const handleAddPin = async () => {
        if(!workspaceId || !token){
            return; // nothing  gets done without user sign in
        }
        setWorkspaceError(null);
        try {
            const response = await fetch(`${API_BASE_URL}/workspaces/${workspaceId}/pins`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                    item_type: newPinType,
                    x: 0, y: 0, placed: false,
                    width: DEFAULT_PIN_WIDTH,
                    height: DEFAULT_PIN_HEIGHT,
                    media_id: newPinType === 'media' ? newPinMediaId : null,
                    note_content: newPinType === 'note' ? newPinNote : null,
                }),
            });
            const data = await response.json().catch(()=>null);
            if(!response.ok) {
                setWorkspaceError(extractErrorMsg(data, "Error: Failed to create pin. Please try again."));
                return;
            }
            if(data){
                setPins((prev) => [...prev, data]);
            }
            closePinMenu();
        } catch {
            setWorkspaceError("Error: Failed to create pin. Please try again.");
        }
        };

        //uploads a selected file and adds it to the media list
        const handleMediaChosen = async (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;

        setIsUploading(true);
        setUploadError(null);

        const formData = new FormData();
        formData.append('file', file);

        try{
            const response = await fetch(`${API_BASE_URL}/media`, {
                method: 'POST',
                body: formData,
            });

            const data = await response.json().catch(() => null);

            if (!response.ok){
                setUploadError(extractErrorMsg(data, 'error'));
                return;
            }

            setMediaItems((previousItems) => [data, ...previousItems]);
            setNewPinMediaId(data.id);
        } catch {
            setUploadError('unable to upload file');
        } finally {
            setIsUploading(false);
            event.target.value = '';
        }
    };

    //loads the pin you want to edit into the window
    const handleEditPin = (pinId: string) => {
        const pin = pins.find((item) => item.id === pinId);

        if(!pin) return;

        setNewPinType(pin.item_type);
        setNewPinNote(pin.note_content ?? '');
        setNewPinMediaId(pin.media_id ?? '');

        setIsEditingPin(true);
        setIsAddPinOpen(true);
        setSelectedPinId(pinId);
    };

    // updates a pin
    const handleSavePin = async () => {
        if (!selectedPinId || !canAddPin || !token) return;
        setWorkspaceError(null);
        try{
            const response = await fetch(`${API_BASE_URL}/pins/${selectedPinId}`, {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                    item_type: newPinType,
                    note_content: newPinType === 'note' ? newPinNote : null,
                    media_id: newPinType === 'media' ? newPinMediaId : null,
                }),
            });
            const data = await response.json().catch(() => null);
            if(!response.ok) {
                setWorkspaceError(extractErrorMsg(data, "Error: Failed to update pin. Please try again."));
                return;
            }
            if (data) {
                setPins((previousPins) => previousPins.map((pin) => (pin.id === selectedPinId ? data : pin)));
            }

            closePinMenu();
            setSelectedPinId(null);
        } catch {
            setWorkspaceError("Error: Failed to update pin. Please try again.");
        }
    };

    //deletes a pin
    const handleDeletePin = async (pinId: string) => {
        const confirmed = window.confirm('Are you sure?');
        if(!confirmed || !token) return; // early exit

        setWorkspaceError(null);
        try{
            const response = await fetch(`${API_BASE_URL}/pins/${pinId}`, {
                method: "DELETE",
                headers: {
                    Authorization: `Bearer ${token}`,
                },
            });
            if(!response.ok) {
                const data = await response.json().catch(() => null);
                setWorkspaceError(extractErrorMsg(data, "Error: Failed to delete pin. Please try again."));
                return;
            }
            setPins((previousPins) => previousPins.filter((item) => item.id !== pinId));
            setSelectedPinId(null);
        } catch {
            setWorkspaceError("Error: Failed to delete pin. Please try again.");
        }
    };

    //======OCR AND PIN TOOL ACTIONS========

    //runs ocr on image pin, also create a new note pin with extracted text
    const handleExtractText = async (pin: Pin) => {
        if(!workspaceId || !token || isExtracting) return;
        if (pin.item_type !== 'media' || !pin.media_id){
            setWorkspaceError("Please select an image pin to extract text.");
            return;
        }

        setIsExtracting(true);
        setWorkspaceError(null);

        try{
            const ocr_response = await fetch(`${API_BASE_URL}/media/${pin.media_id}/ocr`, {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${token}`,
                },
            });
            
            const ocr_data = await ocr_response.json().catch(() => null);
            if(!ocr_response.ok) {
                setWorkspaceError(extractErrorMsg(ocr_data, "Error: Failed to extract text. Please try again later."));
                return;
            }

            const textExtracted = ocr_data?.extracted_text;
            if(!textExtracted || !String(textExtracted).trim()) {
                setWorkspaceError("Error: No text was found in this image. Please try a different one.");
                return;
            }

            const response = await fetch(`${API_BASE_URL}/workspaces/${workspaceId}/pins`, {
                method: "POST",
                headers:{
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                    item_type: "note",
                    x: pin.x +20, //horizontal offset
                    y: pin.y +20, //vertical offset
                    placed: true,
                    width: DEFAULT_PIN_WIDTH,
                    height: DEFAULT_PIN_HEIGHT,
                    media_id: null,
                    note_content: textExtracted,
                }),
            });
            const data = await response.json().catch(() => null);
            if(!response.ok) {
                setWorkspaceError(extractErrorMsg(data, "Error: Failed to create note pin. Please try again."));
                return;
            }
            if(data){
                setPins((prev) => [...prev, data]);
            }
        } catch {
            setWorkspaceError("Error: Failed to extract text. Please try again later.");
        } finally {
            setIsExtracting(false);
        }
    };

    //determines what tool is active and what action to use
    const handlePinClick = (pinId: string) => {
        const pin = pins.find((item) => item.id === pinId)

        //nothing equals null
        if(!pin) return;

        //edit
        if(activeTool === 'edit'){
            handleEditPin(pinId);
            setactiveTool(null);
            return;
        }

        //delete
        if(activeTool === 'delete'){
            handleDeletePin(pinId);
            setactiveTool(null);
            return;
        }

        //ocr
        if (activeTool === 'ocr') {
            handleExtractText(pin);
            setactiveTool(null);
            return;
        }
    };

    //=========PIN DRAG AND DROP===========
    //pin is dragged pt 1
    const handleDragStart=(event: ReactDragEvent<HTMLDivElement>, pinId: string) => {
        const target = event.target;
        if(target instanceof HTMLElement && target.closest('.pin-size-handle')){
            event.preventDefault();
            return;
        }
        
        
        event.dataTransfer.setData('text/plain', pinId);
        event.dataTransfer.effectAllowed = 'move';
    };

    //handles when pin is dragged to board so it knows how to place accordingly
    const handleDragOver = (event: ReactDragEvent<HTMLDivElement>) => {
        event.preventDefault();
    }

    //helper function for saving pins persistence
    const persistPinLayout = async (pinId: string, updates: Partial<Pin>) => {
        if(!token) return; // as always user needs to be signed in
        try {
            const response = await fetch(`${API_BASE_URL}/pins/${pinId}`, {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify(updates),
            });
            const data = await response.json().catch(() => null);

            if(!response.ok) {
                setWorkspaceError(extractErrorMsg(data, "Error: Failed to save pin layout. Please try again."));
                return;
            }
        } catch {
            setWorkspaceError("Error: Failed to save pin layout. Please try again.");
        }
    };

    //places pin where dropped (when let go of mouse)
    const handleBoardDrop = (event: ReactDragEvent<HTMLDivElement>) => {
        event.preventDefault();

        const pinId = event.dataTransfer.getData('text/plain');
        if (!pinId || !boardRef.current) return;

        const pin = pins.find((item) => item.id === pinId);

        if(!pin) return;

        const boardBox = boardRef.current.getBoundingClientRect();

        //keeps pin in board and on cursor
        const maxX = Math.max(0, boardBox.width - pin.width);
        const maxY = Math.max(0, boardBox.height - pin.height);

        const x = clamp(event.clientX - boardBox.left - pin.width/2, 0, maxX);
        const y = clamp(event.clientY - boardBox.top - pin.height/2, 0, maxY);

        setPins((previousPins) =>
            previousPins.map((pin) =>
                pin.id === pinId ? {...pin, placed: true, x, y} : pin
            )
        );

        // saves coordinates and location status to backend
        persistPinLayout(pinId, { placed: true, x, y });
    };

    //places pin back into menu when moved appropriately
    const handleMenuDrop = (event: ReactDragEvent<HTMLElement>) => {
        event.preventDefault();
        const pinId = event.dataTransfer.getData('text/plain');
        if(!pinId) return; // so that non-pin text/files dont send a patch request

        setPins((previousPins) =>
            previousPins.map((pin) =>
                pin.id === pinId ? {...pin, placed: false} : pin
            )
        );

        persistPinLayout(pinId, { placed: false });
    };

    //=============PIN RESIZING===============
    //begin resizing pin
    const handleResizePointerDown = (event: ReactPointerEvent<HTMLDivElement>, pin: Pin) => {
        event.preventDefault();
        event.stopPropagation();

        //mouse button
        if(event.button !== 0) return;

        resizeStartRef.current ={
            pinId: pin.id,
            pointerX: event.clientX,
            pointerY: event.clientY,
            width: pin.width,
            height: pin.height,
        };

        setResizingPinId(pin.id);

        //hollds the tracking of the pointer
        event.currentTarget.setPointerCapture(event.pointerId);
    };

    //actual dragging of the sizing
    const handleResizePointerMove = (event:ReactPointerEvent<HTMLDivElement>) => {
        const start = resizeStartRef.current;

        if(!start || !boardRef.current) return;

        const deltaX = event.clientX - start.pointerX;
        const deltaY = event.clientY - start.pointerY;

        const boardBox = boardRef.current.getBoundingClientRect();

        const pin = pins.find((item) => item.id === start.pinId);
        if(!pin) return;

        const maxWidth = Math.max(MIN_PIN_WIDTH, boardBox.width);
        const maxHeight = Math.max(MIN_PIN_HEIGHT, boardBox.height);

        const newWidth = clamp(start.width + deltaX, MIN_PIN_WIDTH, maxWidth);
        const newHeight = clamp(start.height + deltaY, MIN_PIN_HEIGHT, maxHeight);

        setPins((previousPins) =>
            previousPins.map((pin) => {
                if(pin.id !== start.pinId) return pin;

                const maxX = Math.max(0, boardBox.width - newWidth);
                const maxY = Math.max(0, boardBox.height - newHeight);

                return{
                    ...pin,
                    width: newWidth,
                    height: newHeight,
                    x: clamp(pin.x, 0, maxX),
                    y: clamp(pin.y, 0, maxY)
                };
            })
        );
    };

    //ending the drag and 
    const handleResizePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
        const pinId = resizeStartRef.current?.pinId;
        resizeStartRef.current = null;
        setResizingPinId(null);

        if(event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId);
        }

        if(pinId) {
            const resizedPin = pins.find((item) => item.id === pinId);
            if(resizedPin) {
                persistPinLayout(pinId, {
                    x: resizedPin.x,
                    y: resizedPin.y,
                    width: resizedPin.width,
                    height: resizedPin.height,
                });
            }
        }
    };

    //===========DRAWING AND ERASING=========
    //takes mouse position and converts it intoa position on the board
    const getBoardPoint = (event: ReactPointerEvent<SVGSVGElement>): Point | null => {
        if(!boardRef.current) return null;
        const box = boardRef.current.getBoundingClientRect();
        return{ x: event.clientX - box.left, y: event.clientY - box.top};
    };

    //when you begin drawing
    const handleDrawPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
        if (activeTool !== 'draw') return;
        const point = getBoardPoint(event);
        if(!point) return;
        setCurrentStroke([point]);
        event.currentTarget.setPointerCapture(event.pointerId);
    };

    //during drawing
    const handleDrawPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
        if(!currentStroke) return;
        const point = getBoardPoint(event);
        if (!point) return;
        setCurrentStroke((prev) => (prev ? [...prev, point] : prev));
    };

    //ends drawing
    const handleDrawPointerUp = async () =>{
        if(!currentStroke) return;
        const points = currentStroke;
        setCurrentStroke(null);

        if(points.length < 2 || !workspaceId || !token) return;

        try{
            const response = await fetch(`${API_BASE_URL}/workspaces/${workspaceId}/strokes`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({ points }),
            });
            const data = await response.json().catch(() => null);
            if (!response.ok){
                setWorkspaceError(extractErrorMsg(data, "failed to save drawing"));
                return;
            }
            setStrokes((prev) => [...prev, data]);
        } catch {
            setWorkspaceError("failed to save drawing");
        }
    };

    //removes a stroke from the board
    const eraseStroke = async (strokeId: string) => {
        const stroke = strokes.find((s) => s.id === strokeId);
        if(!stroke || !token) return;

        setStrokes((prev) => prev.filter((s) => s.id !== strokeId));

        try{
            const response = await fetch(`${API_BASE_URL}/strokes/${strokeId}`, {
                method: "DELETE",
                headers: {Authorization: `Bearer ${token}` },
            });

            if(!response.ok && response.status !== 404) {
                setStrokes((prev) => [...prev, stroke]);
                setWorkspaceError("failed to erase drawing");
            }
        } catch {
            setStrokes((prev) => [...prev, stroke]);
            setWorkspaceError( "failed to erase drawing");
        }
    };


    //=========JSX=============
    return (
        <div className="workspace">
            <div 
                className={activeTool ? 'board board-tool-active' : 'board'}
                ref={boardRef} 
                onDragOver={handleDragOver}
                onDrop={handleBoardDrop}
            >
                {/*pin logic for on the board*/}
                {boardPins.map((pin) => {
                    let pinClass = 'pin';
                    if(selectedPinId === pin.id) pinClass += ' pin-selected';
                    if(resizingPinId === pin.id) pinClass += ' pin-resizing';
                    
                    return(
                        <div
                            key={pin.id}
                            className={pinClass}
                            style={{left: pin.x, top:pin.y, width:pin.width, height:pin.height,}}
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
                    className={`drawing-layer${activeTool === 'draw' ? ' drawing-active' : ''}`}
                    onPointerDown={handleDrawPointerDown}
                    onPointerMove={handleDrawPointerMove}
                    onPointerUp={handleDrawPointerUp}
                    onPointerCancel={handleDrawPointerUp}
                >
                    
                    {allStrokes.map((stroke) => {
                        return(
                            <g key={stroke.id}>
                                <polyline
                                    points={stroke.points.map((p) => `${p.x},${p.y}`).join(' ')}
                                    fill="none"
                                    stroke="black"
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
                        );
                    })}
                </svg>

                {/*navbar obv*/}
                <WorkspaceToolbar 
                    activeTool={activeTool}
                    onToolChange={setactiveTool}
                    canExtractText={false}
                    onExtractText={() => {}}
                    isExtracting={isExtracting}
                />
                </div>
            
            {/*sliding menu*/}
            <aside 
                className={`side-menu${isSideMenuOpen ? ' side-menu-open' : ''}`}
                onDragOver={handleDragOver}
                onDrop={handleMenuDrop}
            >
                {/*sliding menu toggle*/}
                <button
                    type="button"
                    className="side-menu-toggle"
                    onClick={() => setIsSideMenuOpen(!isSideMenuOpen)}
                    aria-label={isSideMenuOpen ? 'Close menu' : 'Open Menu'}
                    aria-expanded={isSideMenuOpen}
                >
                    {isSideMenuOpen? '->' : '<-'}
                </button>

                {/*content in the sliding menu*/}
                {isSideMenuOpen &&(
                    <div className="side-menu-content">
                        <h2>{workspaceName}</h2>
                        {workspaceLoading && <p>Loading board, please wait...</p>}
                        {workspaceError && <p className="media-error">{workspaceError}</p>}
                        {/*pin management, add edit delete*/}
                        <section className="pin-management">
                            <h2>Manage Pins</h2>

                            {/*add*/}
                            <button
                                type="button"
                                className="add-pin-button"
                                onClick={openAddPin}
                            >
                                Add Pin
                            </button>

                            {/*I THINK THIS IS WHERE TO HILIGHT*/}
                            {selectedPinId && (
                                <p className="pin-selection-info">
                                    Pin Selected
                                </p>
                            )}
                        </section>

                        {/*tray for unused pins*/}
                        <h2>Available Pins</h2>
                        {menuPins.length === 0 ? (
                            <p>No Pins Found, add some above!</p>
                        ) : (
                            <div className="tray">
                                {menuPins.map((pin) => {
                                    let tileClass = 'tray-tile';
                                    if(selectedPinId === pin.id) tileClass += ' pin-selected';

                                    return(
                                        <div 
                                            key={pin.id} 
                                            className={tileClass}
                                            draggable
                                            onClick={() => handlePinClick(pin.id)}
                                            onDragStart={(event) => handleDragStart(event, pin.id)}
                                        >
                                                {renderPinContent(pin, false)}
                                        </div>
                                    );                        
                                })}
                            </div>
                        )}
            
                        {/* Quick Notes panel goes here. */}
                        <section>
                            <h2>Quick Notes</h2>
                            <button onClick={addQuickNote}>Add Note</button>
                            {/* displays message while saved notes are loading */}
                            {quickNotesLoading && (
                                <p>Loading Quick Notes...</p>
                            )}
                            {quickNotesError && (
                                <p>{quickNotesError}</p>
                            )}
                            {!quickNotesLoading && !quickNotesError && quickNotes.length === 0 && (
                                <p>No Quick Notes have been made yet.</p>
                            )}
                            {!quickNotesLoading && !quickNotesError && quickNotes.length > 0 && (
                                quickNotes.map((note) => (
                                    <div key={note.id}>
                                        <textarea
                                            value={note.text}
                                            onChange={(event) => updateQuickNote(note.id, event.target.value)}
                                            onBlur={(event) => saveQuickNote(note.id, event.target.value)}
                                            rows={3}
                                            placeholder="Write your Quick Note here..."
                                />
                                <button type="button" onClick={() => deleteQuickNote(note.id)}>Delete</button>
                                </div>
                                ))
                            )}
                        </section>   
                    </div>
                )}
            </aside>
            {/*add pin window*/}
            {isAddPinOpen && (
                <div className="pin-menu-overlay">
                    <div className="pin-menu">
                        <h2>
                            {isEditingPin ? 'Edit Pin' : 'Add Pin'}
                        </h2>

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
                                onChange={(event) => 
                                    setNewPinNote(event.target.value)
                                }
                                placeholder="write pin note"
                                rows={4}
                                aria-label="Pin Note"
                            />
                        ):(
                            <div className="media-section">
                                <input
                                    type="file"
                                    accept="image/*,.pdf,.txt,.doc,.docx"
                                    onChange={handleMediaChosen}
                                    disabled={isUploading}
                                />
                                {isUploading && (
                                    <p>Uploading...</p>
                                )}
                                {uploadError && (
                                    <p className="media-error">{uploadError}</p>
                                )}

                                {mediaLoading && (
                                    <p>Loading files...</p>
                                )}
                                {mediaError && (
                                    <p className="media-error">{mediaError}</p>
                                )}
                                {!mediaLoading && !mediaError && mediaItems.length === 0 &&(
                                    <p>No files yet. Upload some above!</p>
                                )}
                                {!mediaLoading && !mediaError && mediaItems.length > 0 &&(
                                    <ul className="media-picker">
                                        {mediaItems.map((item) => {
                                            let rowClass = 'media-row';
                                            if(item.id === newPinMediaId) rowClass += ' media-row-chosen';

                                            return(
                                                <li key={item.id}>
                                                    <button
                                                        type="button"
                                                        className={rowClass}
                                                        onClick={() => setNewPinMediaId(item.id)}
                                                    >
                                                        <strong>{item.filename}</strong>
                                                        <span>
                                                            {item.media_type} * {(item.size_bytes / 1024).toFixed(1)} KB                                                
                                                        </span>
                                                    </button>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                )}
                            </div>
                        )}
                            
                        {/*look into pin sizing*/}

                        {/*save and cancel buttons within add/edit windows*/}
                        <div className="pin-menu-buttons">
                            <button
                                type="button"
                                onClick={
                                    isEditingPin ? handleSavePin : handleAddPin
                                }
                                disabled={!canAddPin}
                            >
                                {isEditingPin ? 'Save Changes' : 'Add Pin'}
                            </button>

                            <button
                                type="button"
                                className="cancel-button"
                                onClick={closePinMenu}
                            >
                                Cancel
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}