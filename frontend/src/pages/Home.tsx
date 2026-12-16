import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import { API_BASE_URL } from '../lib/api';
import './Home.css';

type WorkspaceSummary = {
  id: string;
  name: string;
};

export function Home(){
  const navigate = useNavigate();
  const { token } = useAuth();

  // states
  const [boards, setBoards] = useState<WorkspaceSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState<string|null>(null);

  // load workspaces when auth token becomes available
  // in other words, load only upon sign in
  useEffect(() => {
    if(!token) {
      setIsLoading(false);
      return;
    }

    let isMounted = true;
    const fetchBoards = async () => {
      setIsLoading(true);
      setError(null);

      try{
        const response = await fetch(`${API_BASE_URL}/workspaces`, {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        if(!response.ok){
          throw new Error(`Failed to load boards (${response.status})`);
        }

        const data: WorkspaceSummary[] = await response.json();
        // avoid setting states if the components are not mounted in the middle of request
        if (isMounted) {
          setBoards(data);
        }
      } catch (e) {
        if(isMounted) {
          setError(e instanceof Error ? e.message : "Error: Failed to load boards. Please try again later.");
        }
      } finally {
        if (isMounted){
          setIsLoading(false);
        }
      }
    };
    fetchBoards();

    return () => {
      isMounted = false;
    };
  }, [token]);

  // ask user for a name, also open newly created workspace boards
  const handleCreateFirstBoard = async() => {
    if (!token || isCreating){
      return;
    }

    const name = window.prompt("Please name your new board:");
    if (!name || !name.trim()){
      return;
    }
    setIsCreating(true);
    setError(null);

    try {
      const response = await fetch(`${API_BASE_URL}/workspaces`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ name: name.trim() }),
      });
      if (!response.ok){
        throw new Error(`Error: Failed to create board. (${response.status})`);
      }

      const created: WorkspaceSummary = await response.json();
      setBoards((prev) => [...prev, created]);
      navigate(`/workspace/${created.id}`);
    } catch (e){
      setError(e instanceof Error ? e.message: "Error: Failed to create board. Please try again later.");
    } finally {
      setIsCreating(false);
    }
  };

  const handleDeleteBoard = async (boardId: string, boardName: string) => {
    if (!token) {
      return; // cant do anything if no user is logged in
    }

    const confirmed = window.confirm(`Delete "${boardName}"? This action cannot be undone.`);
    if(!confirmed){
      return;
    }
    setError(null);

    try {
      const response = await fetch(`${API_BASE_URL}/workspaces/${boardId}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error(`Failed to delete board (${response.status})`);
      }
      setBoards((prev) => prev.filter((board) => board.id !== boardId));
    } catch (e) {
      setError(e instanceof Error ? e.message: "Error: Failed to delete this board. Please try again later.");
    }
  };

  return (
    <div className="Signed-In-Home">
      <main className="boards-area">
        {isLoading ? (
          <p className="boards-status">Loading boards, please wait...</p>
        ) : error ? (
          <p className="boards-error" role="alert">{error}</p>
        ) : boards.length === 0 ? (
          <div className="boards-empty">
            <p>No boards yet. Please check again later.</p>
            <button type="button" className="first-board-btn" onClick={handleCreateFirstBoard} disabled={isCreating}>
              {isCreating ? "Creating board, please wait..." : "Create Your First Board"}
            </button>
          </div>
        ) : (
          <div className="board-grid">
            {boards.map((board) => (
              <div key={board.id} className="board-card-wrap">
                <button type="button" className="board-card" onClick={() => navigate(`/workspace/${board.id}`)}>
                  {board.name}
                </button>
                <button type="button" className="board-delete-btn" onClick={() => handleDeleteBoard(board.id, board.name)}>
                  Delete Board
                </button>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}