import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { API_BASE_URL, extractErrorMessage } from '../lib/api';
import './Settings.css';

export const Settings = () => {
    const { user, token, setUser } = useAuth();

    // profile states
    const [username, setUsername] = useState(() => user?.username ?? "");
    const [email, setEmail] = useState(() => user?.email ?? "");
    const [initialProfile, setInitialProfile] = useState(() => ({
        username: user?.username ?? "",
        email: user?.email ?? "",
    }));
    const [isLoadingProfile, setIsLoadingProfile] = useState(() => Boolean(token));
    const [profileError, setProfileError] = useState<string | null>(null);
    const [profileSuccess, setProfileSuccess] = useState<string | null>(null);
    const [isSavingProfile, setIsSavingProfile] = useState(false);

    // password states
    const [currPassword, setCurrPassword] = useState("");
    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [showCurrPassword, setShowCurrPassword] = useState(false);
    const [showNewPassword, setShowNewPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);
    const [passwordError, setPasswordError] = useState<string | null>(null);
    const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);
    const [isSavingPassword, setIsSavingPassword] = useState(false);

    useEffect(() => {
        if (!token) {
            return;
        }

        const controller = new AbortController();

        const fetchProfile = async () => {
            try {
                const response = await fetch(`${API_BASE_URL}/users/me`, {
                    headers: {
                        Authorization: `Bearer ${token}`,
                    },
                    signal: controller.signal,
                });
                const data = await response.json().catch(() => null);
                if (!response.ok) {
                    setProfileError(extractErrorMessage(data, "Failed to load profile."));
                    return;
                }
                setUsername(data.username);
                setEmail(data.email);
                setInitialProfile({ username: data.username, email: data.email });
                setUser(data);
            } catch {
                if (controller.signal.aborted) return;
                setProfileError(
                    "Unable to load your profile. Please check your network connection and try again."
                );
            } finally {
                if (!controller.signal.aborted) {
                    setIsLoadingProfile(false);
                }
            }
        };

        fetchProfile();

        return () => {
            controller.abort();
        };
    }, [token, setUser]);

    const handleProfileSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setProfileError(null);
        setProfileSuccess(null);
        if (!token) {
            setProfileError("Please log in to update your profile.");
            return;
        }
        const cleanedUsername = username.trim();
        const normalizedEmail = email.trim().toLowerCase();
        if (cleanedUsername.length < 2) {
            setProfileError("Username must be at least 2 characters long.");
            return;
        }
        if (
            cleanedUsername === initialProfile.username &&
            normalizedEmail === initialProfile.email.toLowerCase()
        ) {
            setProfileSuccess("Profile is already up to date.");
            return;
        }
        setIsSavingProfile(true);
        try {
            const response = await fetch(`${API_BASE_URL}/users/me`, {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                    username: cleanedUsername,
                    email: normalizedEmail,
                }),
            });
            const data = await response.json().catch(() => null);
            if (!response.ok) {
                setProfileError(
                    extractErrorMessage(data, "Failed to update profile. Please try again.")
                );
                return;
            }
            setUsername(data.username);
            setEmail(data.email);
            setInitialProfile({ username: data.username, email: data.email });
            setUser(data);
            setProfileSuccess("Profile updated successfully!");
        } catch {
            setProfileError(
                "Unable to update your profile. Please check your network connection and try again."
            );
        } finally {
            setIsSavingProfile(false);
        }
    };

    const handlePasswordSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setPasswordError(null);
        setPasswordSuccess(null);
        if (!token) {
            setPasswordError("Please log in to change your password.");
            return;
        }
        if (newPassword.length < 6) {
            setPasswordError("New password must be at least 6 characters long.");
            return;
        }
        if (newPassword !== confirmPassword) {
            setPasswordError("New passwords do not match. Please try again.");
            return;
        }
        setIsSavingPassword(true);
        try {
            const response = await fetch(`${API_BASE_URL}/users/me/password`, {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                    curr_password: currPassword,
                    new_password: newPassword,
                }),
            });
            const data = await response.json().catch(() => null);
            if (!response.ok) {
                setPasswordError(
                    extractErrorMessage(data, "Failed to update password. Please try again.")
                );
                return;
            }
            setCurrPassword("");
            setNewPassword("");
            setConfirmPassword("");
            setPasswordSuccess("Your password was updated!");
        } catch {
            setPasswordError(
                "Unable to update password. Please check your network connection and try again."
            );
        } finally {
            setIsSavingPassword(false);
        }
    };

    const showLoading = Boolean(token) && isLoadingProfile;

    return (
        <div className="settings-container">
            <div className="header">
                <h1 className="text">Settings</h1>
            </div>
            <div className="settings-window">
                <div className="settings-section">
                    <h3>Account Settings</h3>
                    <p>Change your email address or username.</p>
                    {showLoading ? (
                        <div className="settings-loading" role="status" aria-live="polite">
                            <span className="sift-spinner" aria-hidden="true" />
                            <span>Loading your profile...</span>
                        </div>
                    ) : (
                        <form onSubmit={handleProfileSubmit}>
                            <label htmlFor="username">Username</label>
                            <input
                                id="username"
                                type="text"
                                autoComplete="username"
                                minLength={2}
                                maxLength={50}
                                required
                                value={username}
                                onChange={(e) => setUsername(e.target.value)}
                            />
                            <label htmlFor="email">Email Address</label>
                            <input
                                id="email"
                                type="email"
                                autoComplete="email"
                                required
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                            />
                            {profileError && (
                                <p className="error" role="alert">
                                    {profileError}
                                </p>
                            )}
                            {profileSuccess && (
                                <p className="success" role="status">
                                    {profileSuccess}
                                </p>
                            )}
                            <button
                                type="submit"
                                className="settings-submit-btn"
                                disabled={isSavingProfile || !token}
                            >
                                {isSavingProfile ? "Saving, please wait..." : "Save Profile"}
                            </button>
                        </form>
                    )}
                </div>

                <div className="settings-section">
                    <h3>Account Security</h3>
                    <p>Update your password (minimum 6 characters).</p>
                    <form onSubmit={handlePasswordSubmit}>
                        <label htmlFor="curr-password">Current Password</label>
                        <div className="settings-password-wrap">
                            <input
                                id="curr-password"
                                type={showCurrPassword ? "text" : "password"}
                                autoComplete="current-password"
                                required
                                value={currPassword}
                                onChange={(e) => setCurrPassword(e.target.value)}
                            />
                            <button
                                type="button"
                                className="settings-password-toggle"
                                onClick={() => setShowCurrPassword((prev) => !prev)}
                                aria-label={showCurrPassword ? "Hide current password" : "Show current password"}
                                aria-pressed={showCurrPassword}
                            >
                                {showCurrPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                            </button>
                        </div>

                        <label htmlFor="new-password">New Password</label>
                        <div className="settings-password-wrap">
                            <input
                                id="new-password"
                                type={showNewPassword ? "text" : "password"}
                                autoComplete="new-password"
                                minLength={6}
                                maxLength={128}
                                required
                                value={newPassword}
                                onChange={(e) => setNewPassword(e.target.value)}
                            />
                            <button
                                type="button"
                                className="settings-password-toggle"
                                onClick={() => setShowNewPassword((prev) => !prev)}
                                aria-label={showNewPassword ? "Hide new password" : "Show new password"}
                                aria-pressed={showNewPassword}
                            >
                                {showNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                            </button>
                        </div>

                        <label htmlFor="confirm-new-password">Confirm New Password</label>
                        <div className="settings-password-wrap">
                            <input
                                id="confirm-new-password"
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
                                className="settings-password-toggle"
                                onClick={() => setShowConfirmPassword((prev) => !prev)}
                                aria-label={
                                    showConfirmPassword
                                        ? "Hide confirm new password"
                                        : "Show confirm new password"
                                }
                                aria-pressed={showConfirmPassword}
                            >
                                {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                            </button>
                        </div>

                        {passwordError && (
                            <p className="error" role="alert">
                                {passwordError}
                            </p>
                        )}
                        {passwordSuccess && (
                            <p className="success" role="status">
                                {passwordSuccess}
                            </p>
                        )}
                        <button
                            type="submit"
                            className="settings-submit-btn"
                            disabled={isSavingPassword || !token}
                        >
                            {isSavingPassword ? "Updating, please wait..." : "Change Password"}
                        </button>
                    </form>
                </div>

                <Link className="settings-back-link" to="/">
                    <ArrowLeft size={15} aria-hidden="true" />
                    <span>Back to My Boards</span>
                </Link>
            </div>
        </div>
    );
};