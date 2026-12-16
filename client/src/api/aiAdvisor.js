import axios from 'axios';

const resolveAiBaseUrl = () => {
  if (import.meta.env.VITE_AI_SERVICE_URL) {
    return import.meta.env.VITE_AI_SERVICE_URL.replace(/\/$/, '');
  }
  if (import.meta.env.VITE_API_URL) {
    return `${import.meta.env.VITE_API_URL.replace(/\/$/, '')}/ai`;
  }
  return 'http://localhost:8000';
};

const aiAdvisorClient = axios.create({
  baseURL: resolveAiBaseUrl(),
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

export default aiAdvisorClient;
