import { Navigate, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import Home from './pages/Home.jsx';
import Scan from './pages/Scan.jsx';
import Success from './pages/Success.jsx';
import Lookup from './pages/Lookup.jsx';
import Redeem from './pages/Redeem.jsx';
import Station from './pages/Station.jsx';
import NotFound from './pages/NotFound.jsx';

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="scan" element={<Scan />} />
        <Route path="success" element={<Success />} />
        <Route path="lookup" element={<Lookup />} />
        <Route path="redeem" element={<Redeem />} />
        <Route path="station" element={<Station />} />
        {/* Friendly aliases */}
        <Route path="my-rewards" element={<Navigate to="/lookup" replace />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}