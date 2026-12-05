import {Routes, Route, useNavigate, useLocation} from 'react-router-dom';
import App_a from './a/App';
import {useEffect} from 'react';
import NotFound from './system-pages/NotFound';
import ErrorBoundary from './components/ErrorBoundary';

export default function App() {
    const navigate = useNavigate();
    const location = useLocation();

    let curr_version = localStorage.getItem('current_version');

    useEffect(() => {
        if (document.location.pathname == "/") {
            if (!curr_version) {
                curr_version = "a";
                localStorage.setItem('current_version', curr_version);
            }
            navigate(`/${curr_version}`);
        }
    }, []);

    return (
        <ErrorBoundary>
            <Routes>
                <Route path="/a" element={<App_a/>}/>
                <Route path="*" element={<NotFound/>}/>
            </Routes>
        </ErrorBoundary>
    );
}

