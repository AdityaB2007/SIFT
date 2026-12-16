import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Plus } from "lucide-react";
import { useAuth } from "../context/useAuth";
import { API_BASE_URL, extractErrorMessage } from "../lib/api";
import { Modal } from "./Modal";
import "./MyBoardsMenu.css";

export function MyBoardsMenu() {
  const navigate = useNavigate();
  const { token } = useAuth();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [boardName, setBoardName] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const openModal = () => {
    setError(null);
    setBoardName("");
    setIsModalOpen(true);
  };

  const closeModal = () => {
    if (isCreating) return;
    setIsModalOpen(false);
    setError(null);
  };

  // creates a new board
  async function handleCreateBoard(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const trimmed = boardName.trim();
    if (!trimmed) {
      setError("Board name cannot be blank.");
      return;
    }
    if (!token) {
      setError("You must be signed in to create a board.");
      return;
    }
    setIsCreating(true);
    try {
      const response = await fetch(`${API_BASE_URL}/workspaces`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ name: trimmed }),
      });

      const data = await response.json().catch(() => null);
      if (response.status !== 201) {
        throw new Error(
          extractErrorMessage(
            data,
            `Failed to create board (status ${response.status}).`
          )
        );
      }

      if (!data?.id) {
        throw new Error("The server did not return a new board ID.");
      }

      setIsModalOpen(false);
      navigate(`/workspace/${data.id}`);
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Something went wrong creating the board. Please try again later."
      );
    } finally {
      setIsCreating(false);
    }
  }

  return (
    <>
      <aside className="my-boards-menu" aria-label="Board actions">
        <button
          type="button"
          className="my-boards-create-btn"
          onClick={openModal}
          disabled={isCreating}
        >
          <Plus size={18} />
          <span>{isCreating ? "Creating..." : "Create New Board"}</span>
        </button>
        {error && !isModalOpen && (
          <p className="my-boards-menu-error" role="alert">
            {error}
          </p>
        )}
      </aside>

      <Modal
        isOpen={isModalOpen}
        title="Create New Board"
        onClose={closeModal}
      >
        <form className="sift-modal-form" onSubmit={handleCreateBoard}>
          <label className="sift-modal-label">
            Board Name
            <input
              type="text"
              className="sift-modal-input"
              placeholder="e.g., Organic Chemistry Notes"
              maxLength={120}
              autoFocus
              required
              value={boardName}
              onChange={(e) => setBoardName(e.target.value)}
            />
          </label>
          {error && (
            <p className="sift-modal-error" role="alert">
              {error}
            </p>
          )}
          <div className="sift-modal-actions">
            <button
              type="button"
              className="sift-btn-secondary"
              onClick={closeModal}
              disabled={isCreating}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="sift-btn-primary"
              disabled={isCreating}
            >
              {isCreating ? "Creating..." : "Create Board"}
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}