import useAuthActions from "@/hooks/useAuthActions";
import type { AuthenticatedEntity, EntityType } from "@/types";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";

interface AuthContextType {
	isLoading: boolean;
	isAuthenticated: boolean;
	entity: AuthenticatedEntity | null;
	changeUserName: (name: string) => void;
	entityType: EntityType | null;
	registerBeforeLogout: (callback: () => void | Promise<void>) => () => void;
	authMethods: ReturnType<typeof useAuthActions>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
	const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
	const [entity, setEntity] = useState<AuthenticatedEntity | null>(null);
	const [entityType, setEntityType] = useState<EntityType | null>(null);
	const [isLoading, setIsLoading] = useState<boolean>(true);
	const beforeLogoutCallbacks = useRef<Set<() => void | Promise<void>>>(new Set());

	const authMethods = useAuthActions({
		setIsAuthenticated,
		setEntity,
		setEntityType,
		setIsLoading,
		beforeLogoutCallbacks,
	});

	const registerBeforeLogout = useCallback((callback: () => void | Promise<void>) => {
		beforeLogoutCallbacks.current.add(callback);
		return () => {
			beforeLogoutCallbacks.current.delete(callback);
		};
	}, []);

	const changeUserName = useCallback((name: string): void => {
		setEntity(prev => {
			if (!prev) return null;
			return {
				...prev,
				name,
			};
		});
	}, []);

	useEffect(() => {
		void authMethods.checkSession();
	}, []);

	return (
		<AuthContext.Provider
			value={{
				isLoading,
				isAuthenticated,
				entity,
				changeUserName,
				entityType,
				registerBeforeLogout,
				authMethods,
			}}
		>
			{children}
		</AuthContext.Provider>
	);
}

export function useAuth(): AuthContextType {
	const context = useContext(AuthContext);
	if (!context) throw new Error("useAuth must be used within an AuthProvider");
	return context;
}
