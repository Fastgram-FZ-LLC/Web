import { useEffect, useState } from 'react';

export default function ServerError(props) {
    const [lightOn, setLightOn] = useState(false);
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
    useEffect(() => {

    }, []);
    return (
        <>
            <style>{`
        .space-background {
          position: fixed;
          top: 0; left: 0;
          width: 100vw;
          height: 100vh;
          background: radial-gradient(circle at 30% 40%, #0d1b2a, #1b263b, #415a77);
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

        .satellite {
          position: absolute;
          width: 160px;
          height: 160px;
          background-image: url('/satellite.png');
          background-size: cover;
          top: 20%;
          left: 50%;
          transform: translateX(-50%);
          animation: drift 10s ease-in-out infinite;
          opacity: 0.9;
        }

        .signal {
          position: absolute;
          width: 10px;
          height: 10px;
          top: 10%;
          left: 54%;
          background: radial-gradient(circle, #00f0ff, transparent 60%);
          border-radius: 50%;
          animation: pulseSignal 1.5s ease-in-out infinite;
          pointer-events: none;
        }

        @keyframes drift {
          0%, 100% { transform: translateX(-50%) translateY(0); }
          50% { transform: translateX(-50%) translateY(-15px); }
        }

        @keyframes pulseSignal {
          0% { transform: scale(1); opacity: 1; }
          50% { transform: scale(2.5); opacity: 0.3; }
          100% { transform: scale(1); opacity: 0.9; }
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

        .reconnecting {
          font-size: 1.2rem;
          color: #00e0ff;
          text-shadow: 0 0 6px #00e0ff88;
          animation: blink 3s infinite;
          margin-bottom: 1.5em;
        }

        @keyframes blink {
          0%, 100% { opacity: 1; }
          50% { opacity: 0; }
        }

        .retry-button {
          background: transparent;
          border: 2px solid #fff;
          color: #fff;
          padding: 10px 20px;
          font-size: 1rem;
          border-radius: 5px;
          cursor: pointer;
          transition: background 0.3s ease, color 0.3s ease;
        }

        .retry-button:hover {
          background: #fff;
          color: #000;
        }

        @media (max-width: 600px) {
          .satellite {
            width: 100px;
            height: 100px;
          }
          .signal {
            top: 12%;
            left: 54%;
            width: 6px;
            height: 6px;
          }
        }

      `}</style>

            <div className="space-background">
                <div className="stars"></div>
                <div className="stars2"></div>
                <div className="stars3"></div>
                <div className="satellite"></div>
                <div className="signal"></div>
            </div>

            <div className="content">
                <h1>🚧 Fastgram is out of range</h1>
                <h3>The signal faded somewhere beyond the stars.</h3>
                <div className="reconnecting">Trying to reconnect...</div>
                <button className="retry-button" onClick={() => window.location.reload()}>
                    Try again
                </button>
            </div>
        </>
    );
}
