import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from './context/AuthProvider';
import AppRouter from './router';

/**
 * Application root: wires client-side routing and authentication state around
 * the route tree.
 * @returns {import('react').JSX.Element} The rendered application.
 */
function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRouter />
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
