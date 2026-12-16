import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "./context/useAuth";
import { SiteNavbar } from "./components/Navbar";
import { HomeFooter } from "./components/HomeFooter";
import {MyBoardsMenu} from "./components/MyBoardsMenu";

//this contains the logic for site navbar
export function AppLayout(){
    //allows for location use to see what page
    const location = useLocation();
    const navigate = useNavigate();
    const { user, logout } = useAuth();

    const handleLogout = () => {
        logout();
        navigate("/mainhome");
    };

    //the different pages a person can be
    const isMyBoardsHome = location.pathname === "/";
    const isMainHome = location.pathname === "/mainhome";
    const isWorkspace = location.pathname === "/workspace" || location.pathname.startsWith("/workspace");
    //the or statement in the isWorkspace variable is necessary because
    //once boards open at /workspace/<uuid>, checking for only an exact "/workspace"
    //would hide My Boards as well as the profile dropdown
    const isSettings = location.pathname === "/settings";

    return(
        <>
            <SiteNavbar
                showAuth={isMainHome && !user} //login/register links
                showMyBoards={(isWorkspace || isSettings || isMainHome) && Boolean(user)} //the my boards button
                showWelcome={Boolean(user) && isMyBoardsHome} //the welcome user message
                showProfile={Boolean(user) && (isMyBoardsHome || isWorkspace || isSettings || isMainHome)} //the profile bit
                userName={user?.username ?? "USER"}
                onLogout={handleLogout}
            />

            <div className="app-body">
                {isMyBoardsHome && Boolean(user) && <MyBoardsMenu />}

                <main className="app-main">
                    <Outlet />
                </main>
            </div>

            {isMainHome && <HomeFooter />}
        </>
    );
}