
import { View, type ViewProps } from "react-native";

import { Colors, ThemeColor } from "@/constants/theme";
import { useAppTheme } from "@/context/AppThemeContext";

export type ThemedViewProps = ViewProps & {
  lightColor?: string;
  darkColor?: string;
  type?: ThemeColor;
};

export function ThemedView({
  style,
  lightColor,
  darkColor,
  type = "background",
  ...otherProps
}: ThemedViewProps) {
  const { isDark } = useAppTheme();
  const theme = isDark ? Colors.dark : Colors.light;

  const backgroundColor = isDark
    ? darkColor ?? theme[type]
    : lightColor ?? theme[type];

  return (
    <View
      style={[{ backgroundColor }, style]}
      {...otherProps}
    />
  );
}