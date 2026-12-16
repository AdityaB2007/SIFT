import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import { API_BASE_URL } from '../lib/api';
import './Login.css';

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

export const Login = () => {
    //form state
    const [identifier, setIdentifier] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState<string|null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);

    const navigate = useNavigate();
    const location = useLocation();
    const { login } = useAuth();

    //checkif user registered
    const registeredNow = (location.state as { registered? : boolean } | null)?.registered === true;
    
    //submit login credentials
    const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setError(null);
        setIsSubmitting(true);

        try {
            const response = await fetch(`${API_BASE_URL}/login`, {
                method: "POST",
                headers: { "Content-Type": "application/json"},
                body: JSON.stringify({
                    identifier: identifier.trim(),
                    password,
                }),
            });
            const data = await response.json().catch(() => null);

            if(!response.ok){
                setError(extractErrorMsg(data, "Error: Invalid username or password."));
                return;
            }

            login(data.access_token, data.user);
            navigate("/");
        } catch {
            setError("Error: Unable to log in. Please check your network connection and try again.");
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="login-container">
            <form className="login-window" onSubmit={handleLogin}>
                <h2>Sign In</h2>
                {registeredNow && !error && (
                    <p className="login-success">Account created successfully! Please sign in.</p>
                )}
                {error && <p className="login-error">{error}</p>}
                <div className="login-fields">
                    <label htmlFor="identifier">Username or Email Address</label>
                    <input
                        id="identifier" type="text" required
                        value={identifier} onChange={(e) => setIdentifier(e.target.value)}
                    />
                </div>
                
                <div className="login-fields">
                    <label htmlFor="password">Password</label>
                    <input id="password" type="password" required
                    value={password} onChange={(e) => setPassword(e.target.value)}
                    />
                </div>

                <button type="submit" className="login-button" disabled={isSubmitting}>
                    {isSubmitting ? "Logging in, please wait..." : "Login"}
                </button>

                <p>
                    Don't have an account? <Link to="/register">Register</Link>
                </p>
            </form>
        </div>
   );
}