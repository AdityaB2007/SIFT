import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { API_BASE_URL, extractErrorMessage } from '../lib/api';
import './Login.css';

export const Login = () => {
    // form state
    const [identifier, setIdentifier] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);

    const navigate = useNavigate();
    const location = useLocation();
    const { login } = useAuth();

    // check if user registered
    const registeredNow = (location.state as { registered?: boolean } | null)?.registered === true;

    // submit login credentials
    const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setError(null);
        setIsSubmitting(true);

        try {
            const response = await fetch(`${API_BASE_URL}/login`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    identifier: identifier.trim(),
                    password,
                }),
            });
            const data = await response.json().catch(() => null);

            if (!response.ok) {
                setError(extractErrorMessage(data, "Invalid username/email or password."));
                return;
            }

            login(data.access_token, data.user);
            navigate("/");
        } catch {
            setError("Unable to log in. Please check your network connection and try again.");
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="login-container">
            <form className="login-window" onSubmit={handleLogin}>
                <div className="login-header">
                    <h2>Sign In</h2>
                    <p className="login-subtitle">Sign in to access your corkboard workspaces.</p>
                </div>

                {registeredNow && !error && (
                    <p className="login-success" role="status">
                        Account created successfully! Please sign in.
                    </p>
                )}
                {error && (
                    <p className="login-error" role="alert">
                        {error}
                    </p>
                )}

                <div className="login-fields">
                    <label htmlFor="identifier">Username or Email Address</label>
                    <input
                        id="identifier"
                        type="text"
                        autoComplete="username"
                        required
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                    />
                </div>

                <div className="login-fields">
                    <label htmlFor="password">Password</label>
                    <div className="password-input-wrap">
                        <input
                            id="password"
                            type={showPassword ? "text" : "password"}
                            autoComplete="current-password"
                            required
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                        />
                        <button
                            type="button"
                            className="password-toggle-btn"
                            onClick={() => setShowPassword((prev) => !prev)}
                            aria-label={showPassword ? "Hide password" : "Show password"}
                            aria-pressed={showPassword}
                        >
                            {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                        </button>
                    </div>
                </div>

                <button type="submit" className="login-button" disabled={isSubmitting}>
                    {isSubmitting ? "Logging in, please wait..." : "Log In"}
                </button>

                <p className="login-footer-link">
                    Don&apos;t have an account? <Link to="/register">Register</Link>
                </p>
            </form>
        </div>
    );
};