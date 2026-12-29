import {Routes, Route, Navigate} from 'react-router-dom';
import App_a from './a/App';
import NotFound from './system-pages/NotFound';
import ErrorBoundary from './components/ErrorBoundary';

export default function App() {
    // "/" is sent on to the version of the app at once, as a route: the page "404" is not drawn even for a frame.
    let version = localStorage.getItem('current_version');
    if (!version) {
        version = 'a';
        localStorage.setItem('current_version', version);
    }

    return (
        <ErrorBoundary>
            <Routes>
                <Route path="/" element={<Navigate to={`/${version}`} replace/>}/>
                <Route path="/a" element={<App_a/>}/>
                <Route path="*" element={<NotFound/>}/>
            </Routes>
        </ErrorBoundary>
    );
}
