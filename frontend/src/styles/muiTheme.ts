import { createTheme } from '@mui/material/styles';

export const muiTheme = createTheme({
  palette: {
    primary: {
      main: '#2563EB',
      dark: '#142D50',
    },
    secondary: {
      main: '#4F46E5',
    },
    success: {
      main: '#16A34A',
    },
    error: {
      main: '#DC2626',
    },
    warning: {
      main: '#D97706',
    },
    text: {
      primary: '#172033',
      secondary: '#64748B',
    },
    background: {
      default: '#F5F7FB',
      paper: '#FFFFFF',
    },
  },
  typography: {
    fontFamily: "'Inter', 'Plus Jakarta Sans', system-ui, sans-serif",
  },
  shape: {
    borderRadius: 12,
  },
  components: {
    MuiButton: {
      styleOverrides: {
        root: {
          textTransform: 'none',
          fontWeight: 600,
          borderRadius: '10px',
        },
      },
    },
  },
});
