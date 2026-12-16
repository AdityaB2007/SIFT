import { Link } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import './MainHome.css';
import ropeSign from '../assets/hanging_corkboard.webp';
import greenCheck from '../assets/green_check.webp';
import notepad from '../assets/notepad.png';
import corkboard from '../assets/paper_cork.png';
import stickyNote from '../assets/sticky_note.avif';
import siftlogotitle from '../assets/sift_logo_with_title.png';

export const MainHome = () => {
    const { user } = useAuth();

    return (
        <div className="mainhome-container">

            {/* This is the sift board at the top. */}
            <div className="first-part">
                <div className="first-sign-wrapper">
                    <img src={ropeSign} alt="Hanging wooden corkboard sign" className="rope-sign" />
                    <div className="main-text">
                        <img src={siftlogotitle} alt="SIFT Logo" className="sift-logo-title" />
                    </div>
                </div>
                <div className="mainhome-cta">
                    {user ? (
                        <Link to="/" className="mainhome-cta-primary">
                            Open My Boards
                        </Link>
                    ) : (
                        <>
                            <Link to="/register" className="mainhome-cta-primary">
                                Get Started
                            </Link>
                            <Link to="/login" className="mainhome-cta-secondary">
                                Sign In
                            </Link>
                        </>
                    )}
                </div>
            </div>

            {/* Literally everything else. */} 
            <div className="second-part">
                {/* This is the notepad section. */}
                <div className="notepad-part">
                    <div className="written1">
                        <img src={corkboard} alt="Corkboard" className="corkboard" />
                        <div className="boardhome">
                            <h3>What is SIFT?</h3>
                            <p className="small-text"> SIFT is a web-based note-taking application that brings text and images together in a single organized workspace.</p>
                        </div>
                    </div>
                    <img src={notepad} alt="Notepad" className="notepad" />
                </div>

                {/* The sticky note section. */}
                <div className="sticky-note-part">
                    <div className="written1">
                        <img src={corkboard} alt="Corkboard" className="corkboard" />
                        <div className="boardhome">
                            <h3>What does SIFT do?</h3>
                            <p className="small-text2"> Users can create and edit notes, upload and annotate images, extract text data, and connect related content to make their information easier to search, organize, and navigate.</p>
                        </div>
                    </div>
                    <img src={stickyNote} alt="Sticky Note" className="sticky-note" />
                </div>

                {/* Green checkmark section. */}
                <div className="green-check-part">
                    <div className="written1">
                        <img src={corkboard} alt="Corkboard" className="corkboard" />
                        <div className="boardhome">
                            <h3>The goal of SIFT</h3>
                            <p className="small-text3">Our ultimate goal is to make note-taking a more visual, connected, and efficient experience instead of a painful and mundane activity.</p>
                        </div>
                    </div>
                    <img src={greenCheck} alt="Green Check" className="green-check" />
                </div>

            </div>
        </div>
    )
}