import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { Modal } from '../components/Modal';
import { useAuth } from '../context/useAuth';
import { API_BASE_URL, extractErrorMessage } from '../lib/api';
import './Home.css';

type WorkspaceSummary = {
  id: string;
  name: string;
};

export function Home() {
  const navigate = useNavigate();
  const { token } = useAuth();

  // board list states
  const [boards, setBoards] = useState<WorkspaceSummary[]>([]);
  const [isLoading, setIsLoading] = useState(() => Boolean(token));
  const [error, setError] = useState<string | null>(null);
  const [reloadCount, setReloadCount] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');

  // create modal states
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createName, setCreateName] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  // rename modal states
  const [renamingBoard, setRenamingBoard] = useState<WorkspaceSummary | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [renameError, setRenameError] = useState<string | null>(null);
  const [isRenaming, setIsRenaming] = useState(false);

  // delete modal states
  const [deletingBoard, setDeletingBoard] = useState<WorkspaceSummary | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // load workspaces when auth token becomes available
  useEffect(() => {
    if (!token) {
      return;
    }

    const controller = new AbortController();

    const fetchBoards = async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/workspaces`, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${token}`,
          },
          signal: controller.signal,
        });

        const data = await response.json().catch(() => null);
        if (!response.ok) {
          throw new Error(
            extractErrorMessage(data, `Failed to load boards (${response.status}).`)
          );
        }

        setBoards(Array.isArray(data) ? data : []);
        setError(null);
      } catch (err) {
        if (controller.signal.aborted) return;
        setError(
          err instanceof Error
            ? err.message
            : 'Failed to load boards. Please try again later.'
        );
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    };

    fetchBoards();

    return () => {
      controller.abort();
    };
  }, [token, reloadCount]);

  const filteredBoards = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return boards;
    return boards.filter((board) => board.name.toLowerCase().includes(query));
  }, [boards, searchQuery]);

  const handleRetry = () => {
    if (!token) return;
    setIsLoading(true);
    setError(null);
    setReloadCount((count) => count + 1);
  };

  const openCreateModal = () => {
    setCreateName('');
    setCreateError(null);
    setIsCreateOpen(true);
  };

  const handleCreateSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token || isCreating) return;

    const trimmed = createName.trim();
    if (!trimmed) {
      setCreateError('Board name cannot be blank.');
      return;
    }

    setIsCreating(true);
    setCreateError(null);

    try {
      const response = await fetch(`${API_BASE_URL}/workspaces`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ name: trimmed }),
      });

      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(
          extractErrorMessage(data, `Failed to create board (${response.status}).`)
        );
      }

      const created: WorkspaceSummary = data;
      setBoards((prev) => [created, ...prev]);
      setIsCreateOpen(false);
      navigate(`/workspace/${created.id}`);
    } catch (err) {
      setCreateError(
        err instanceof Error
          ? err.message
          : 'Failed to create board. Please try again later.'
      );
    } finally {
      setIsCreating(false);
    }
  };

  const openRenameModal = (board: WorkspaceSummary) => {
    setRenamingBoard(board);
    setRenameValue(board.name);
    setRenameError(null);
  };

  const handleRenameSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token || !renamingBoard || isRenaming) return;

    const trimmed = renameValue.trim();
    if (!trimmed) {
      setRenameError('Board name cannot be blank.');
      return;
    }

    if (trimmed === renamingBoard.name) {
      setRenamingBoard(null);
      return;
    }

    setIsRenaming(true);
    setRenameError(null);

    try {
      const response = await fetch(
        `${API_BASE_URL}/workspaces/${renamingBoard.id}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ name: trimmed }),
        }
      );

      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(
          extractErrorMessage(data, `Failed to rename board (${response.status}).`)
        );
      }

      const updated: WorkspaceSummary = data;
      setBoards((prev) =>
        prev.map((board) => (board.id === updated.id ? updated : board))
      );
      setRenamingBoard(null);
    } catch (err) {
      setRenameError(
        err instanceof Error
          ? err.message
          : 'Failed to rename board. Please try again later.'
      );
    } finally {
      setIsRenaming(false);
    }
  };

  const openDeleteModal = (board: WorkspaceSummary) => {
    setDeletingBoard(board);
    setDeleteError(null);
  };

  const handleConfirmDelete = async () => {
    if (!token || !deletingBoard || isDeleting) return;

    setIsDeleting(true);
    setDeleteError(null);

    try {
      const response = await fetch(
        `${API_BASE_URL}/workspaces/${deletingBoard.id}`,
        {
          method: 'DELETE',
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(
          extractErrorMessage(data, `Failed to delete board (${response.status}).`)
        );
      }

      const deletedId = deletingBoard.id;
      setBoards((prev) => prev.filter((board) => board.id !== deletedId));
      setDeletingBoard(null);
    } catch (err) {
      setDeleteError(
        err instanceof Error
          ? err.message
          : 'Failed to delete this board. Please try again later.'
      );
    } finally {
      setIsDeleting(false);
    }
  };

  const effectiveLoading = token ? isLoading : false;

  return (
    <div className="Signed-In-Home">
      <section className="boards-area" aria-label="My Boards">
        <div className="boards-shell">
          <header className="boards-header">
            <div className="boards-title-group">
              <h1>My Boards</h1>
              {!effectiveLoading && !error && (
                <span className="boards-count-pill">
                  {boards.length} {boards.length === 1 ? 'board' : 'boards'}
                </span>
              )}
            </div>

            {!effectiveLoading && !error && boards.length > 0 && (
              <div className="boards-controls">
                <div className="boards-search-wrap">
                  <Search size={16} className="boards-search-icon" aria-hidden="true" />
                  <input
                    type="search"
                    className="boards-search-input"
                    placeholder="Filter boards..."
                    aria-label="Filter boards"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>
                <button
                  type="button"
                  className="sift-btn-primary"
                  onClick={openCreateModal}
                >
                  <Plus size={16} />
                  <span>New Board</span>
                </button>
              </div>
            )}
          </header>

          {effectiveLoading ? (
            <div className="boards-status-card" role="status" aria-live="polite">
              <span className="sift-spinner" aria-hidden="true" />
              <span>Loading your boards...</span>
            </div>
          ) : error ? (
            <div className="boards-error-card" role="alert">
              <p className="boards-error-text">{error}</p>
              <button
                type="button"
                className="sift-btn-primary"
                onClick={handleRetry}
              >
                Try Again
              </button>
            </div>
          ) : boards.length === 0 ? (
            <div className="boards-empty">
              <h2>No boards yet</h2>
              <p>
                Create your first corkboard workspace to start organizing notes,
                images, and PDFs.
              </p>
              <button
                type="button"
                className="first-board-btn"
                onClick={openCreateModal}
              >
                <Plus size={18} />
                <span>Create Your First Board</span>
              </button>
            </div>
          ) : filteredBoards.length === 0 ? (
            <div className="boards-empty">
              <p>No boards match &ldquo;{searchQuery.trim()}&rdquo;.</p>
              <button
                type="button"
                className="sift-btn-secondary"
                onClick={() => setSearchQuery('')}
              >
                Clear Filter
              </button>
            </div>
          ) : (
            <div className="board-grid">
              {filteredBoards.map((board) => (
                <article key={board.id} className="board-card-wrap">
                  <button
                    type="button"
                    className="board-card"
                    onClick={() => navigate(`/workspace/${board.id}`)}
                  >
                    <span className="board-card-accent" aria-hidden="true" />
                    <span className="board-card-title">{board.name}</span>
                    <span className="board-card-hint">Open workspace →</span>
                  </button>

                  <div className="board-card-actions">
                    <button
                      type="button"
                      className="board-action-btn"
                      onClick={() => openRenameModal(board)}
                      aria-label={`Rename ${board.name}`}
                    >
                      <Pencil size={14} />
                      <span>Rename</span>
                    </button>
                    <button
                      type="button"
                      className="board-delete-btn"
                      onClick={() => openDeleteModal(board)}
                      aria-label={`Delete ${board.name}`}
                    >
                      <Trash2 size={14} />
                      <span>Delete</span>
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      <Modal
        isOpen={isCreateOpen}
        title="Create New Board"
        onClose={() => {
          if (!isCreating) setIsCreateOpen(false);
        }}
      >
        <form className="sift-modal-form" onSubmit={handleCreateSubmit}>
          <label className="sift-modal-label">
            Board Name
            <input
              type="text"
              className="sift-modal-input"
              placeholder="e.g., Study Guide"
              maxLength={120}
              autoFocus
              required
              value={createName}
              onChange={(e) => setCreateName(e.target.value)}
            />
          </label>
          {createError && (
            <p className="sift-modal-error" role="alert">
              {createError}
            </p>
          )}
          <div className="sift-modal-actions">
            <button
              type="button"
              className="sift-btn-secondary"
              onClick={() => setIsCreateOpen(false)}
              disabled={isCreating}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="sift-btn-primary"
              disabled={isCreating}
            >
              {isCreating ? 'Creating...' : 'Create Board'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={renamingBoard !== null}
        title="Rename Board"
        onClose={() => {
          if (!isRenaming) setRenamingBoard(null);
        }}
      >
        <form className="sift-modal-form" onSubmit={handleRenameSubmit}>
          <label className="sift-modal-label">
            New Board Name
            <input
              type="text"
              className="sift-modal-input"
              maxLength={120}
              autoFocus
              required
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
            />
          </label>
          {renameError && (
            <p className="sift-modal-error" role="alert">
              {renameError}
            </p>
          )}
          <div className="sift-modal-actions">
            <button
              type="button"
              className="sift-btn-secondary"
              onClick={() => setRenamingBoard(null)}
              disabled={isRenaming}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="sift-btn-primary"
              disabled={isRenaming}
            >
              {isRenaming ? 'Saving...' : 'Save Name'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={deletingBoard !== null}
        title="Delete Board"
        onClose={() => {
          if (!isDeleting) setDeletingBoard(null);
        }}
      >
        <p className="sift-modal-text">
          Are you sure you want to delete{' '}
          <strong>&ldquo;{deletingBoard?.name}&rdquo;</strong>? All pins,
          drawings, and Quick Notes in this board will be permanently removed.
        </p>
        {deleteError && (
          <p className="sift-modal-error" role="alert">
            {deleteError}
          </p>
        )}
        <div className="sift-modal-actions">
          <button
            type="button"
            className="sift-btn-secondary"
            onClick={() => setDeletingBoard(null)}
            disabled={isDeleting}
          >
            Cancel
          </button>
          <button
            type="button"
            className="sift-btn-danger"
            onClick={handleConfirmDelete}
            disabled={isDeleting}
          >
            {isDeleting ? 'Deleting...' : 'Delete Board'}
          </button>
        </div>
      </Modal>
    </div>
  );
}