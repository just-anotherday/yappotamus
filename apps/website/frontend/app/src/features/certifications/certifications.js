export const certifications = [
  {
    id: 'az-900',
    title: 'Azure Fundamentals',
    issuer: 'Microsoft',
    exam: 'AZ-900',
    description: 'Cloud concepts, Azure architecture and services, and tools for managing and governing Azure resources.',
    featured: true,
    earnedOn: '',
    verificationUrl: '',
  },
]

export function selectHighlights(entries) {
  const earned = entries.filter(entry => entry.earnedOn)
  const featured = earned.filter(entry => entry.featured)
  if (featured.length) return featured.slice(0, 3)
  if (earned.length) return earned.slice(0, 3)
  return entries.slice(0, 1)
}
