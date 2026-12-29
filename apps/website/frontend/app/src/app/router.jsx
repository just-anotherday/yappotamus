import { createBrowserRouter, Navigate, redirect } from 'react-router-dom'
import MainLayout from '../components/layout/MainLayout'
import HomePage from '../features/home/HomePage'
import CertificationsPage from '../features/certifications/CertificationsPage'
import ProjectsPage from '../features/projects/ProjectsPage'
import RecipesPage from '../features/recipes/RecipesPage'
import RecipePage from '../features/recipes/RecipePage'

function redirectRecipe({ request }) {
  const id = new URL(request.url).searchParams.get('recipe') || 'panmee'
  return redirect('/recipes/' + encodeURIComponent(id))
}

export const router = createBrowserRouter([
  {
    path: '/',
    element: <MainLayout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'certifications', element: <CertificationsPage /> },
      { path: 'projects', element: <ProjectsPage /> },
      { path: 'recipes', element: <RecipesPage /> },
      { path: 'recipes/:recipeId', element: <RecipePage /> },
      { path: 'recipe', loader: redirectRecipe },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
])
