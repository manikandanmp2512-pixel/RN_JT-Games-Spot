
import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useColorScheme } from "react-native";

type AppThemeContextType = {
  isDark: boolean;
  toggleTheme: () => void;
  setDarkMode: (value: boolean) => void;
};

const AppThemeContext = createContext<
  AppThemeContextType | undefined
>(undefined);

export function AppThemeProvider({
  children,
}: {
  children: ReactNode;
}) {
  const systemScheme = useColorScheme();

  const [isDark, setIsDark] = useState(
    systemScheme === "dark"
  );

  const value = useMemo(
    () => ({
      isDark,
      toggleTheme: () => {
        setIsDark((previous) => !previous);
      },
      setDarkMode: (value: boolean) => {
        setIsDark(value);
      },
    }),
    [isDark]
  );

  return (
    <AppThemeContext.Provider value={value}>
      {children}
    </AppThemeContext.Provider>
  );
}

export function useAppTheme() {
  const context = useContext(AppThemeContext);

  if (!context) {
    throw new Error(
      "useAppTheme must be used inside AppThemeProvider"
    );
  }

  return context;
}