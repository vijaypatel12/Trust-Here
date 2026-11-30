import { Outlet } from 'react-router-dom';
import LandingNavbar from '../components/landing/LandingNavbar';
import Footer from '../components/landing/Footer';

/**
 * Layout for public marketing pages: landing navbar, routed page and footer.
 * @returns {import('react').JSX.Element} Layout wrapping the matched child route.
 */
export default function PublicLayout() {
  return (
    <div className="min-h-screen">
      <LandingNavbar />
      <Outlet />
      <Footer />
    </div>
  );
}
