import './App.css';
import { Routes, Route, useNavigate } from 'react-router-dom';
import App_a from './a/App';
import { useEffect } from 'react';

export default function App() {
    const navigate = useNavigate();
    let curr_version = localStorage.getItem('current_version');

    useEffect(() => {
        if (curr_version === null) {
            curr_version = "a";
            localStorage.setItem('current_version', curr_version);
        }
        navigate(`/${curr_version}`);
    }, []);

  return (
      <Routes>
          {/*<Route path="/" element={<App />} />*/}
          <Route path="/a" element={<App_a/>} />
          {/*<Route path="*" element={<NotFound />} />*/}
      </Routes>
  );
}

