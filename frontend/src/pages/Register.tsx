import { useState } from 'react';
import type { FormEvent } from 'react';
import './Register.css'
import { Link, useNavigate } from 'react-router-dom';
import { API_BASE_URL } from '../lib/api';

//extract error message from API
const extractErrorMsg = (data: unknown, fallback: string): string => {
    if(
        data !== null && typeof data === "object" &&
        "detail" in data && typeof (data as { detail: unknown }).detail === "string"
    ) {
        return (data as { detail: string }).detail;
    }
    return fallback;
};

export const Register = () => {
    //form state
    const [username, setUsername] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [error, setError] = useState<string|null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);

    const navigate = useNavigate();

    //submit registration details
    const handleRegister = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setError(null);
        if(password !== confirmPassword) {
            setError("Error: Passwords do not match. Please check your inputs and try again.");
            return;
        }
        if(!username.trim()) {
            setError("Error: Username cannot be blank. Please enter a valid username.");
            return;
        }

        setIsSubmitting(true);
        try {
            const response = await fetch(`${API_BASE_URL}/register`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    username: username.trim(),
                    email: email.trim(),
                    password,
                }),
            });
            const data = await response.json().catch(() => null);
            
            if(!response.ok) {
                setError(extractErrorMsg(data, "Error: Unable to register. Please try again."));
                return;
            }

            navigate("/login", { state: { registered: true } });
        } catch {
            setError("Error: Unable to register. Please check your network connection and try again.");
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="register-container">
            <form className="registration-form" onSubmit={handleRegister}>
                <h2>Create Account</h2>
                <div className="inputs">
                    {error && <p className="register-error">{error}</p>}

                    <label htmlFor="register-username">Username</label>
                    <input id="register-username" type="text" required
                    value={username} onChange={(e) => setUsername(e.target.value)}
                    />

                    <label htmlFor="register-email">Email</label>
                    <input id="register-email" type="email" required
                    value={email} onChange={(e) => setEmail(e.target.value)}
                    />

                    <label htmlFor="register-password">Password</label>
                    <input id="register-password" type="password" required
                    value={password} onChange={(e) => setPassword(e.target.value)}
                    />

                    <label htmlFor="register-confirm-password">Confirm Password</label>
                    <input id="register-confirm-password" type="password" required
                    value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)}
                    />

                    <button type="submit" disabled={isSubmitting}>
                        {isSubmitting ? "Registering, please wait..." : "Register"}
                    </button>
                </div>

                <p className="login-link">
                    Already have an account? <Link to="/login">Log In</Link>
                </p>
            </form>
        </div>
    );
};