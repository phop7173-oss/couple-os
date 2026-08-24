import { useLocalSearchParams, useRouter } from "expo-router";
import { DateDetailScreen } from "../src/screens/DateDetailScreen";
import { appRoutes } from "../src/navigation/routes";

export default function DateDetailRoute(): React.JSX.Element {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const router = useRouter();
  const rawId = params.id;
  const dateId = typeof rawId === "string" ? rawId : Array.isArray(rawId) ? (rawId[0] ?? null) : null;

  return (
    <DateDetailScreen
      dateId={dateId}
      onBack={() => {
        void router.navigate(appRoutes.dates);
      }}
    />
  );
}
