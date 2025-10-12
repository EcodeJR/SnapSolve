import { FaSpinner } from 'react-icons/fa';

export const LoadingSpinner = ({ size = 20, color = 'text-blue-500' }) => (
  <div className="flex items-center justify-center">
    <FaSpinner 
      className={`animate-spin ${color}`} 
      size={size} 
      aria-label="Loading..."
    />
  </div>
);

export const TypingIndicator = () => (
  <div className="flex items-center space-x-1 px-2 py-1 rounded-full bg-gray-100 dark:bg-gray-700 w-fit">
    <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
    <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
    <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
  </div>
);
