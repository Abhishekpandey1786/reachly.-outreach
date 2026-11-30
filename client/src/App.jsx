import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import Layout from './components/Layout';
import Auth from './pages/Auth';
import Dashboard from './pages/Dashboard';
import Campaigns from './pages/Campaigns';
import NewCampaign from './pages/NewCampaign';
import CampaignDetail from './pages/CampaignDetail';
import Prospects from './pages/Prospects';
import Inbox from './pages/Inbox';
import Mailboxes from './pages/Mailboxes';
function App(){return <AuthProvider><BrowserRouter><Routes><Route path="/login" element={<Auth mode="login"/>}/><Route path="/signup" element={<Auth mode="signup"/>}/><Route element={<ProtectedRoute><Layout/></ProtectedRoute>}><Route path="/" element={<Dashboard/>}/><Route path="/campaigns" element={<Campaigns/>}/><Route path="/campaigns/new" element={<NewCampaign/>}/><Route path="/campaigns/:id" element={<CampaignDetail/>}/><Route path="/prospects" element={<Prospects/>}/><Route path="/inbox" element={<Inbox/>}/><Route path="/mailboxes" element={<Mailboxes/>}/></Route></Routes></BrowserRouter></AuthProvider>}
export default App;
