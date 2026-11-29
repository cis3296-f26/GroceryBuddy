import { useNavigate } from "react-router-dom";
import { useState, useEffect } from 'react'
import { supabase, useSession } from '../supabase'
import { profileStore } from '../profile'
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
    const userId = useSession()?.user?.id
    const [profile, setProfile] = useState({ status: "loading", name: "", connected: true })
    const [signingOut, setSigningOut] = useState(false)
    const [deleting, setDeleting] = useState(false)
    const [signOutError, setSignOutError] = useState("")
    const [deleteError, setDeleteError] = useState("")
    const [userEmail, setUserEmail] = useState("");
    const [createdAt, setCreatedAt] = useState("");
    const [lastLogin, setLastLogin] = useState("");
    const [googleName, setGoogleName] = useState("");
    const displayUserName =
        profile.status === "loading" ? "Loading…"
        : profile.status === "error" ? "Could not load"
        : profile.name
            ? profile.name.charAt(0).toUpperCase() + profile.name.slice(1).toLowerCase()
            : "Not provided"
    const displayFullName = googleName || "Not provided"

    useEffect(() => {
        async function getUserEmail() {
            const{ data, error } = await supabase.auth.getUser();

            if(error) {
                console.error("Could not get user: ", error.message);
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

    useEffect(() => {
        if (!userId) return
        const controller = new AbortController()
        profileStore.load(userId, { signal: controller.signal }).then(({ answers, connected }) => {
            if (!controller.signal.aborted) setProfile({ status: "ready", name: answers.name || "", connected })
        }).catch(() => {
            if (!controller.signal.aborted) setProfile({ status: "error", name: "", connected: true })
        })
        return () => controller.abort()
    }, [userId]);

    async function signOut() {
        setSignOutError("")
        setSigningOut(true)
        const { error } = await supabase.auth.signOut()
        if (error) {
            setSignOutError("Could not sign out. Please try again.")
            setSigningOut(false)
        }
    }

    async function deleteAccount() {
        setDeleteError("")
        setDeleting(true)
        try {
            await profileStore.deleteAccount(userId)
        } catch (error) {
            setDeleteError(error.message)
            setDeleting(false)
            return
        }
        // The account is gone, so only this browser's session needs clearing.
        await supabase.auth.signOut({ scope: "local" })
        navigate("/", { replace: true })
    }
    return (
        <div className="settings-layout">
            <Sidebar signOut={signOut} />
            <main className="settings-main">
                <div className="settings-header">
                    <h1>Settings</h1>
                    <p>Manage your account and GroceryBuddy experience</p>
                </div>

                <div className="settings-content">
                    {profile.status === "ready" && !profile.connected && (
                        <p className="settings-notice" role="status">
                            Your grocery profile is saved on this device only for now.
                        </p>
                    )}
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

                        <button className="settings-action logout-action"
                        type="button"
                        disabled={signingOut}
                        onClick={signOut}>
                            {signingOut ? "Signing out…" : "Sign Out"}
                        </button>
                        <button className="settings-action delete-action"
                        type="button"
                        onClick={() => { setDeleteError(""); setShowDeleteModal(true) }}>
                            Delete Account
                        </button>
                        {signOutError && <p className="settings-error" role="alert">{signOutError}</p>}
                        {showDeleteModal && (
                            <div className="delete-modal-overlay">
                                <div className="delete-modal">
                                    <h2>Delete your Account?</h2>
                                    <p>
                                        Are you sure you want to delete your account? 
                                        This is permanent and cannot be undone. 
                                    </p>
                                    {deleteError && <p className="settings-error" role="alert">{deleteError}</p>}
                                    <div className="delete-modal-buttons">
                                        <button
                                        type="button"
                                        className="cancel-delete-button"
                                        disabled={deleting}
                                        onClick={() => setShowDeleteModal(false)}
                                        >Cancel
                                        </button>
                                        <button
                                        type="button"
                                        className="confirm-delete-button"
                                        disabled={deleting || !userId}
                                        onClick={deleteAccount}>
                                            {deleting ? "Deleting…" : "Delete Account"}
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