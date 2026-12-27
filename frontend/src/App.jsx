import { lazy, Suspense, useEffect } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import { ThemeProvider } from './context/ThemeContext'
import { ContentProvider } from './context/ContentContext'
import PageSEO from './components/PageSEO'

const StudentLayout = lazy(() => import('./layouts/StudentLayout'))
const Dashboard = lazy(() => import('./pages/Dashboard'))
const Courses = lazy(() => import('./pages/Courses'))
const CourseDetail = lazy(() => import('./pages/CourseDetail'))
const Materials = lazy(() => import('./pages/Materials'))
const Papers = lazy(() => import('./pages/Papers'))
const Profile = lazy(() => import('./pages/Profile'))
const Home = lazy(() => import('./pages/Home'))
const Auth = lazy(() => import('./pages/Auth'))
const Admin = lazy(() => import('./pages/Admin'))
const Quantum = lazy(() => import('./pages/Quantum'))

function RemovePrerender() {
  useEffect(() => {
    document.querySelector('.seo-prerender')?.remove()
  }, [])
  return null
}

function AdminOnly() {
  const { user, authReady } = useAuth()
  if (!authReady) return <div className="page-loading" role="status">Checking your account…</div>
  return user?.isAdmin ? <Admin/> : <Navigate to="/admin/login" replace/>
}

export default function App() {
  return <ThemeProvider><AuthProvider><ContentProvider><PageSEO/><Suspense fallback={<div className="page-loading" role="status">Loading page...</div>}><RemovePrerender/><Routes>
    <Route path="/" element={<Home/>}/>
    <Route path="/login" element={<Auth/>}/>
    <Route path="/admin/login" element={<Auth mode="admin"/>}/>
    <Route path="/signup" element={<Auth mode="signup"/>}/>
    <Route path="/forgot-password" element={<Auth mode="forgot"/>}/>
    <Route element={<StudentLayout/>}>
      <Route path="/dashboard" element={<Dashboard/>}/>
      <Route path="/courses" element={<Courses/>}/>
      <Route path="/courses/:id" element={<CourseDetail/>}/>
      <Route path="/quantum" element={<Quantum/>}/>
      <Route path="/materials" element={<Materials/>}/>
      <Route path="/papers" element={<Papers/>}/>
      <Route path="/profile" element={<Profile/>}/>
      <Route path="/admin" element={<AdminOnly/>}/>
    </Route>
    <Route path="*" element={<Navigate to="/dashboard" replace/>}/>
  </Routes></Suspense></ContentProvider></AuthProvider></ThemeProvider>
}
