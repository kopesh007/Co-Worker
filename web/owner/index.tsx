import { Navigate, Route, Routes } from 'react-router-dom'
import Dashboard from './Dashboard'
import Post from './Post'
import './owner.css'

export default function OwnerRoutes() {
  return <Routes>
    <Route index element={<Dashboard />} />
    <Route path="post" element={<Post />} />
    <Route path="history" element={<Dashboard history />} />
    <Route path="*" element={<Navigate to="/owner" replace />} />
  </Routes>
}
