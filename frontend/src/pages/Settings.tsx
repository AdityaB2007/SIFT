import './Settings.css'
import { Link } from 'react-router-dom';
import { useState, useEffect } from 'react';
import type { FormEvent } from 'react';
import { useAuth } from '../context/useAuth';
import { API_BASE_URL } from '../lib/api';

export const Settings = () => {
    const { token, setUser } = useAuth();
    // profile states
    const [username, setUsername] = useState("");
    const [email, setEmail] = useState("");
    const [profileError, setProfileError] = useState<string|null>(null);
    const [profileSuccess, setProfileSuccess] = useState<string|null>(null);
    const [isSavingProfile, setIsSavingProfile] = useState(false);

    // password states
    const [currPassword, setCurrPassword] = useState("");
    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [passwordError, setPasswordError] = useState<string|null>(null);
    const [passwordSuccess, setPasswordSuccess] = useState<string|null>(null);
    const [isSavingPassword, setIsSavingPassword] = useState(false);

    const extractErrorMsg = (data: unknown, fallback: string): string => {
        if (
            data !== null && typeof data === "object" &&
            "detail" in data && typeof(data as { detail: unknown }).detail === "string"
        ) {
            return (data as { detail: string }).detail;
        }
        return fallback;
    };

    useEffect(() => {
        if (!token) {
            setProfileError("Error: Please log in.");
            return;
        }
        const fetchProfile = async () => {
            try {
                const response = await fetch(`${API_BASE_URL}/users/me`, {
                    headers: {
                        Authorization: `Bearer ${token}`,
                    },
                });
                const data = await response.json();
                if (!response.ok) {
                    setProfileError(extractErrorMsg(data, "Error: Failed to load profile."));
                    return;
                }
                setUsername(data.username);
                setEmail(data.email);
                setUser(data);
            } catch {
                setProfileError("Error: Unable to load your profile. Please check your network connection and try again.");
            }
        };
        fetchProfile();
    }, [token]);

    const handleProfileSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setProfileError(null);
        setProfileSuccess(null);
        if (!token) {
            setProfileError("Error: Please log in.");
            return;
        }
        if (!username.trim()) {
            setProfileError("Error: Username cannot be blank. Please enter a valid username.");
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
                    username: username.trim(),
                    email: email.trim(),
                }),
            });
            const data = await response.json().catch(() => null);
            if (!response.ok) {
                setProfileError(extractErrorMsg(data, "Error: Failed to update profile. Please try again."));
                return;
            }
            setUsername(data.username);
            setEmail(data.email);
            setUser(data);
            setProfileSuccess("Success! Profile updated successfully!");
        } catch {
            setProfileError("Error: Unable to update your profile. Please check your network connection and try again.");
        } finally {
            setIsSavingProfile(false);
        }
    };

    const handlePasswordSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setPasswordError(null);
        setPasswordSuccess(null);
        if (!token) {
            setPasswordError("Error: Please log in.");
            return;
        }
        if (newPassword !== confirmPassword) {
            setPasswordError("Error: New passwords do not match. Please try again.");
            return;
        }
        if (!newPassword) {
            setPasswordError("Error: New password cannot be empty. Please enter a valid password.");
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
                setPasswordError(extractErrorMsg(data, "Error: Failed to update password. Please try again."));
                return;
            }
            setCurrPassword("");
            setNewPassword("");
            setConfirmPassword("");
            setPasswordSuccess("Success! Your password was updated!");
        } catch {
            setPasswordError("Error: Unable to update password. Please check your network connection and try again.");
        } finally {
            setIsSavingPassword(false);
        }
    };


    //====JSX====
    return (
        <div className="settings-container">
            <div className="header">
                <div className="text">Settings</div>
                <div className="underline"></div>
            </div>
            <div className="settings-window">
                <div className="settings-section">
                    <h3>Account Settings</h3>
                    <p>Change your email address or username.</p>
                    <form onSubmit={handleProfileSubmit}>
                        {/* for username */}
                        <label htmlFor="username">Username</label>
                        <input id="username" type="text" required
                        value={username} onChange={(e) => setUsername(e.target.value)}
                        />
                        {/* for email */}
                        <label htmlFor="email">Email Address</label>
                        <input id="email" type="email" required
                        value={email} onChange={(e) => setEmail(e.target.value)}
                        />
                        {profileError && <p className="error">{profileError}</p>}
                        {profileSuccess && <p className="success">{profileSuccess}</p>}
                        {/* submit button */}
                        <button type="submit" disabled={isSavingProfile || !token}>
                            {isSavingProfile ? "Saving, please wait..." : "Save Profile"}
                        </button>
                    </form>
                </div>
                <div className="settings-section">
                    <h3>Account Security</h3>
                    <form onSubmit={handlePasswordSubmit}>
                        <label>
                            Current Password
                            <input
                                type="password" required value={currPassword}
                                onChange={(e) => setCurrPassword(e.target.value)}
                            />
                        </label>
                        <label>
                            New Password
                            <input
                                type="password" required value={newPassword}
                                onChange={(e) => setNewPassword(e.target.value)}
                            />
                        </label>
                        <label>
                            Confirm New Password
                            <input
                                type="password" required value={confirmPassword}
                                onChange={(e) => setConfirmPassword(e.target.value)}
                            />
                        </label>
                        {passwordError && <p className="error">{passwordError}</p>}
                        {passwordSuccess && <p className="success">{passwordSuccess}</p>}
                        <button type="submit" disabled={isSavingPassword || !token}>
                            {isSavingPassword ? "Updating, please wait..." : "Change Password"}
                        </button>
                    </form>
                </div>
                <div>
                    <Link to="/">Back to My Boards</Link>
                </div>
            </div>
        </div>
    );
};