import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import { API_BASE_URL } from "../lib/api";
import "./MyBoardsMenu.css";

export function MyBoardsMenu() {

    const navigate = useNavigate();
    const { token } = useAuth();
    const [isCreating, setIsCreating] = useState(false);
    const [error, setError] = useState<string|null>(null);

    //creates a new board
    async function handleCreateBoard(){
        setError(null);
        const name = window.prompt("Please pick a name for your new board:");
        if(!name || !name.trim()){
            return;
        } // name cant be blank field
        if(!token){ // if user isnt signed in
            setError("You must be signed in to create a board.");
            return;
        }
        setIsCreating(true);
        try{
            const response = await fetch(`${API_BASE_URL}/workspaces`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({ name: name.trim() }),
            });
            
            if(response.status !== 201) {
                const errorData = await response.text().catch(() => "");
                throw new Error(
                    errorData || `Error: Failed to create board (status ${response.status}).`
                );
            }

            const created = await response.json();
            if(!created?.id) {
                throw new Error("Error: The server did not include a new board ID.");
            }

            navigate(`/workspace/${created.id}`);
        } catch (e) {
            setError(
                e instanceof Error ? e.message : "Something went wrong creating the board. Please try again later."
            );
        } finally {
            setIsCreating(false);
        }
    }

    return (
        <div className="my-boards-menu">
            <button type="button" onClick={handleCreateBoard} disabled={isCreating}>
                {isCreating ? "Creating board, please wait..." : "Create New Board"}
            </button>
            {error && <p className="my-board-menu-error">{error}</p>}
        </div>
    );
}