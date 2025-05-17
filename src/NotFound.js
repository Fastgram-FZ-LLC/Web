import { useEffect } from 'react';

export default function NotFound() {
    useEffect(() => {
        const prevBodyStyle = document.body.style.cssText;
        document.body.style.margin = '0';
        document.body.style.padding = '0';
        document.body.style.height = '100vh';
        document.body.style.background = 'transparent';
        document.body.style.color = 'white';
        document.body.style.fontFamily = "'Segoe UI', sans-serif";
        document.body.style.overflow = 'hidden';

        const disableContextMenu = (e) => e.preventDefault();
        document.addEventListener('contextmenu', disableContextMenu);

        return () => {
            document.body.style.cssText = prevBodyStyle;
            document.removeEventListener('contextmenu', disableContextMenu);

        };
    }, []);

    return (
        <>
            <style>{`
                .space-background {
                    position: fixed;
                    top: 0; left: 0;
                    width: 100vw;
                    height: 100vh;
                    background: radial-gradient(circle at 20% 30%, #1a1a2e, #0f3460 60%, #16213e 100%);
                    overflow: hidden;
                    z-index: -1;
                }

                .stars, .stars2, .stars3 {
                    position: absolute;
                    top: 0; left: 0;
                    width: 100%;
                    height: 100%;
                    background-repeat: repeat;
                    background-size: contain;
                    pointer-events: none;
                    animation: twinkle 20s linear infinite;
                }

                .stars {
                    background-image:
                        radial-gradient(2px 2px at 20px 30px, white, transparent),
                        radial-gradient(1.5px 1.5px at 50px 80px, #ddd, transparent),
                        radial-gradient(1px 1px at 80px 150px, #eee, transparent);
                    background-size: 100px 100px;
                    opacity: 0.8;
                    animation-duration: 25s;
                }

                .stars2 {
                    background-image:
                        radial-gradient(1.5px 1.5px at 30px 50px, white, transparent),
                        radial-gradient(1px 1px at 70px 120px, #ccc, transparent);
                    background-size: 50px 50px;
                    opacity: 0.5;
                    animation-duration: 35s;
                }

                .stars3 {
                    background-image:
                        radial-gradient(1px 1px at 10px 20px, white, transparent);
                    background-size: 25px 25px;
                    opacity: 0.3;
                    animation-duration: 45s;
                }

                @keyframes twinkle {
                    0%, 100% { opacity: 0.8; }
                    50% { opacity: 0.2; }
                }

                .planet {
                    position: absolute;
                    border-radius: 50%;
                    box-shadow: 0 0 15px 5px rgba(255, 255, 255, 0.2);
                    filter: drop-shadow(0 0 5px rgba(255,255,255,0.4));
                }

                .planet1 {
                    width: 120px;
                    height: 120px;
                    background: radial-gradient(circle at 40% 40%, #ff6f61, #b23a48);
                    top: 20%;
                    left: 15%;
                    animation: orbit1 60s linear infinite;
                    transform-origin: center center;
                }

                .planet2 {
                    width: 80px;
                    height: 80px;
                    background: radial-gradient(circle at 30% 30%, #6fb3ff, #375a9b);
                    top: 65%;
                    left: 70%;
                    animation: orbit2 90s linear infinite;
                    transform-origin: center center;
                }

                .planet3 {
                    width: 50px;
                    height: 50px;
                    background: radial-gradient(circle at 60% 60%, #aaff8c, #4d804d);
                    top: 40%;
                    left: 80%;
                    animation: orbit3 75s linear infinite;
                    transform-origin: center center;
                }

                @keyframes orbit1 {
                    0%, 100% { transform: rotate(0deg) translate(0, 0); }
                    50% { transform: rotate(180deg) translate(20px, -15px); }
                }

                @keyframes orbit2 {
                    0%, 100% { transform: rotate(0deg) translate(0, 0); }
                    50% { transform: rotate(180deg) translate(-25px, 20px); }
                }

                @keyframes orbit3 {
                    0%, 100% { transform: rotate(0deg) translate(0, 0); }
                    50% { transform: rotate(180deg) translate(10px, -10px); }
                }

                .astronaut {
                    position: absolute;
                    width: 180px;
                    height: 180px;
                    background-image: url('/astronaut.png');
                    background-size: cover;
                    top: 20%;
                    left: 50%;
                    transform: translateX(-50%);
                    animation: float 12s ease-in-out infinite, pulse 4s ease-in-out infinite;
                    opacity: 0.9;
                }

                @keyframes float {
                    0%, 100% { transform: translateX(-50%) translateY(0); }
                    50% { transform: translateX(-50%) translateY(-20px); }
                }

                @keyframes pulse {
                    0%, 100% { transform: scale(1) translateX(-50%); }
                    50% { transform: scale(1.05) translateX(-50%); }
                }

                .content {
                    position: relative;
                    z-index: 1;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    height: 100vh;
                    text-align: center;
                    padding: 20px;
                    user-select: none;
                }

                h1 {
                    font-size: clamp(2rem, 5vw, 3.5rem);
                    margin-bottom: 0.5em;
                    text-shadow: 0 0 10px #ffffffaa;
                }

                h3 {
                    font-weight: 400;
                    font-size: clamp(1rem, 2.5vw, 1.8rem);
                    text-shadow: 0 0 6px #ffffffbb;
                    margin-bottom: 1em;
                }

                .back-link {
                    color: white;
                    font-size: 1.2rem;
                    text-decoration: underline;
                    transition: color 0.3s ease;
                }

                .back-link:hover {
                    color: #aad;
                }

                @media (max-width: 600px) {
                    .astronaut {
                        width: 120px;
                        height: 120px;
                        top: 25%;
                    }

                    .planet1, .planet2, .planet3 {
                        opacity: 0.5;
                        filter: blur(1px);
                    }
                }
            `}</style>

            <div className="space-background">
                <div className="stars"></div>
                <div className="stars2"></div>
                <div className="stars3"></div>

                <div className="planet planet1"></div>
                <div className="planet planet2"></div>
                <div className="planet planet3"></div>
                <div className="astronaut"></div>
            </div>

            <div className="content">
                <h1>404: Fastgram missed this page</h1>
                <h3>But don't worry – your chat is still in orbit 🌍</h3>
            </div>
        </>
    );
}
