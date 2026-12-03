
import { Colors } from "@/constants/theme";
import { useAppTheme } from "@/context/AppThemeContext";

export function useTheme() {
  const { isDark } = useAppTheme();

  return isDark ? Colors.dark : Colors.light;
}
