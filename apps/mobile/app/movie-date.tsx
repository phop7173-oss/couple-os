import { useLocalSearchParams, useRouter } from "expo-router";
import { MovieDateReadinessScreen } from "../src/screens/MovieDateReadinessScreen";
import { appRoutes } from "../src/navigation/routes";

export default function MovieDateRoute(): React.JSX.Element {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const router = useRouter();
  const rawId = params.id;
  const movieDateId =
    typeof rawId === "string" ? rawId : Array.isArray(rawId) ? (rawId[0] ?? null) : null;

  return (
    <MovieDateReadinessScreen
      movieDateId={movieDateId}
      onConnectCouple={() => {
        router.navigate(appRoutes.couple);
      }}
    />
  );
}
