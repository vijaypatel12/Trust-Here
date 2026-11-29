import { Outlet } from 'react-router-dom';
import LandingNavbar from '../components/landing/LandingNavbar';
import Footer from '../components/landing/Footer';

export default function PublicLayout() {
  return (
    <div className="min-h-screen">
      <LandingNavbar />
      <Outlet />
      <Footer />
    </div>
  );
}
