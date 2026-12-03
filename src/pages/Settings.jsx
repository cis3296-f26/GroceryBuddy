import { useNavigate } from "react-router-dom";
import { useState, useEffect } from 'react'
import { supabase } from '../supabase'
import { api } from '../api'
import { signOutAccount, deleteAccount } from '../account'
import Sidebar from "../pages/Sidebar";
import "./Settings.css"

function Settings(){
    const navigate = useNavigate();

    const settingsSections =[
        {
        title: "Account",
        items: [
            {
                icon: "👥",
                name: "Personal Information",
                description: "View your details",
            },
        ],
    },
    {
        title: "Grocery Preferences",
        items: [
            {
                icon: "📃",
                name: "My Grocery Profile",
                description: "Review or edit your onboarding information",
                action: () => navigate("/onboarding?mode=edit"),
            },
        ],
    },
    ];
    const [showPersonalInfo, setShowPersonalInfo] = useState(false);
    const [showDeleteModal, setShowDeleteModal] = useState(false);
    const [savedAnswers, setSavedAnswers] = useState({});
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    async function accountAction(action) {
        setBusy(true); setError('');
        try { await action(); navigate('/', { replace: true }); }
        catch (err) { setError(err.message); }
        finally { setBusy(false); }
    }
    useEffect(() => {
        let active = true;
        api('accounts/profile/').then(profile => { if (active) setSavedAnswers(profile.answers); })
            .catch(err => { if (active) setError(err.message); });
        return () => { active = false; };
    }, []);
    const [userEmail, setUserEmail] = useState("");
    const [createdAt, setCreatedAt] = useState("");
    const [lastLogin, setLastLogin] = useState("");
    const [googleName, setGoogleName] = useState("");
    const displayUserName = savedAnswers.name
        ? savedAnswers.name.charAt(0).toUpperCase() + savedAnswers.name.slice(1).toLowerCase()
        : "Not provided"
    const displayFullName = googleName || "Not provided"

    useEffect(() => {
        async function getUserEmail() {
            const{ data, error } = await supabase.auth.getUser();

            if(error) {
                setError("Could not load account details. Please try again.");
                return;
            }
            setUserEmail(data.user?.email || "");
            setCreatedAt(data.user?.created_at || "");
            setLastLogin(data.user?.last_sign_in_at || "");
            setGoogleName(data.user?.user_metadata?.full_name ||
                data.user?.user_metadata?.name ||
                ""
            );
        }
        getUserEmail();
    }, []);
    return (
        <div className="settings-layout dash-shell">
            <Sidebar signOut={() => accountAction(signOutAccount)} />
            <main className="settings-main app-page">
                <div className="settings-header app-page-header">
                    <div>
                        <h1>Settings</h1>
                        <p>Manage your account and GroceryBuddy experience</p>
                    </div>
                </div>

                <div className="settings-content">
                    {error && <p role="alert">{error}</p>}
                    {settingsSections.map((section) => (
                        <section className="settings-card" key={section.title}>
                            <h2>{section.title}</h2>

                            <div className="settings-items">
                                {section.items.map((item) => (
                                    <div key={item.name}>
                                    <button
                                    className="settings-item"
                                    key={item.name}
                                    type="button"
                                    onClick={() => {
                                        if(item.name === "Personal Information"){
                                            setShowPersonalInfo(!showPersonalInfo);
                                        } else {
                                            item.action?.();
                                        }
                                    }}
                                    >
                                        <span className="settings-icon">
                                            {item.icon}
                                        </span>

                                        <span className="settings-item-text">
                                            <strong>{item.name}</strong>
                                            <small>{item.description}</small>
                                        </span>

                                        <span className="settings-arrow">
                                        {item.name === "Personal Information" && showPersonalInfo ? "⌄" : "›"}
                                        </span>
                                    </button>

                                    {item.name === "Personal Information" && (
                                        <div className={`personal-info-details ${showPersonalInfo ? "open" : ""}`}>
                                        <p><strong>Name: </strong>{displayFullName}</p>
                                        <p><strong>Preferred Name: </strong>{displayUserName}</p>
                                        <p><strong>Email: </strong>{userEmail || "Not available"}</p>
                                        <p>
                                            <strong>Account Created: </strong>{" "}
                                            {createdAt
                                            ? new Date(createdAt).toLocaleDateString()
                                        : "Not available"}
                                        </p>
                                        <p>
                                            <strong>Last Login: </strong>{" "}
                                            {lastLogin
                                            ? new Date(lastLogin).toLocaleDateString()
                                        : "Not available"}
                                        </p>
                                        </div>
                                    )}
                                    </div>
                                ))}
                            </div>
                        </section>
                    ))}

                    <section className="settings-card settings-account-actions">
                        <h2>Account Actions</h2>

                        <div className="settings-action-buttons">
                        <button className="settings-action logout-action"
                        type="button" disabled={busy} onClick={() => accountAction(signOutAccount)}>Sign Out</button>
                        <button className="settings-action delete-action"
                        type="button"
                        disabled={busy} onClick={() => setShowDeleteModal(true)}>
                            Delete Account
                        </button>
                        </div>
                        {showDeleteModal && (
                            <div className="delete-modal-overlay">
                                <div className="delete-modal">
                                    <h2>Delete your Account?</h2>
                                    {error && <p role="alert">{error}</p>}
                                    <p>
                                        Are you sure you want to delete your account? 
                                        This is permanent and cannot be undone. 
                                    </p>
                                    <div className="delete-modal-buttons">
                                        <button
                                        className="cancel-delete-button"
                                        disabled={busy}
                                        onClick={() => setShowDeleteModal(false)}
                                        >Cancel
                                        </button>
                                        <button
                                        className="confirm-delete-button"
                                        disabled={busy}
                                        onClick={() => accountAction(deleteAccount)}> {busy ? 'Deleting…' : 'Delete Account'}
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )}
                    </section>
                </div>
            </main>
        </div>
    );
}

export default Settings;