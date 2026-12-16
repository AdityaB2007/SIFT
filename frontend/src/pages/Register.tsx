import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { API_BASE_URL, extractErrorMessage } from '../lib/api';
import './Register.css';

export const Register = () => {
    // form state
    const [username, setUsername] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);

    const navigate = useNavigate();

    // submit registration details
    const handleRegister = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setError(null);

        const cleanedUsername = username.trim();
        if (cleanedUsername.length < 2) {
            setError("Username must be at least 2 characters long.");
            return;
        }
        if (password.length < 6) {
            setError("Password must be at least 6 characters long.");
            return;
        }
        if (password !== confirmPassword) {
            setError("Passwords do not match. Please check your inputs and try again.");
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
                    username: cleanedUsername,
                    email: email.trim(),
                    password,
                }),
            });
            const data = await response.json().catch(() => null);

            if (!response.ok) {
                setError(extractErrorMessage(data, "Unable to register. Please try again."));
                return;
            }

            navigate("/login", { state: { registered: true } });
        } catch {
            setError("Unable to register. Please check your network connection and try again.");
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="register-container">
            <form className="registration-form" onSubmit={handleRegister}>
                <div className="register-header">
                    <h2>Create Account</h2>
                    <p className="register-subtitle">Start organizing notes, media, and markups with SIFT.</p>
                </div>

                {error && (
                    <p className="register-error" role="alert">
                        {error}
                    </p>
                )}

                <div className="inputs">
                    <div className="register-field">
                        <label htmlFor="register-username">Username</label>
                        <input
                            id="register-username"
                            type="text"
                            autoComplete="username"
                            minLength={2}
                            maxLength={50}
                            required
                            value={username}
                            onChange={(e) => setUsername(e.target.value)}
                        />
                        <span className="field-hint">2–50 characters</span>
                    </div>

                    <div className="register-field">
                        <label htmlFor="register-email">Email</label>
                        <input
                            id="register-email"
                            type="email"
                            autoComplete="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                        />
                    </div>

                    <div className="register-field">
                        <label htmlFor="register-password">Password</label>
                        <div className="register-password-wrap">
                            <input
                                id="register-password"
                                type={showPassword ? "text" : "password"}
                                autoComplete="new-password"
                                minLength={6}
                                maxLength={128}
                                required
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                            />
                            <button
                                type="button"
                                className="register-password-toggle"
                                onClick={() => setShowPassword((prev) => !prev)}
                                aria-label={showPassword ? "Hide password" : "Show password"}
                                aria-pressed={showPassword}
                            >
                                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                            </button>
                        </div>
                        <span className="field-hint">At least 6 characters</span>
                    </div>

                    <div className="register-field">
                        <label htmlFor="register-confirm-password">Confirm Password</label>
                        <div className="register-password-wrap">
                            <input
                                id="register-confirm-password"
                                type={showConfirmPassword ? "text" : "password"}
                                autoComplete="new-password"
                                minLength={6}
                                maxLength={128}
                                required
                                value={confirmPassword}
                                onChange={(e) => setConfirmPassword(e.target.value)}
                            />
                            <button
                                type="button"
                                className="register-password-toggle"
                                onClick={() => setShowConfirmPassword((prev) => !prev)}
                                aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
                                aria-pressed={showConfirmPassword}
                            >
                                {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                            </button>
                        </div>
                    </div>

                    <button type="submit" className="register-submit-btn" disabled={isSubmitting}>
                        {isSubmitting ? "Registering, please wait..." : "Create Account"}
                    </button>
                </div>

                <p className="login-link">
                    Already have an account? <Link to="/login">Log In</Link>
                </p>
            </form>
        </div>
    );
};