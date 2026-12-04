import { API_ROUTES } from "@/config/routes";
import { useNotification } from "@/contexts/NotificationContext";
import useApiService from "@/hooks/useApiService";
import type { AuthenticatedEntity, EntityType } from "@/types";
import type { ForgotPasswordSchema, LoginSchema, OrganizationSignupSchema, ResetPasswordSchema, SignupSchema } from "@/types/validation";
import { useCallback, type Dispatch, type RefObject, type SetStateAction } from "react";
import { useNavigate } from "react-router-dom";

export interface ConsentRequest {
	consent: boolean;
	client_id: string;
	scopes: string[];
}

interface UseAuthActionsParams {
	setIsAuthenticated: Dispatch<SetStateAction<boolean>>;
	setEntity: Dispatch<SetStateAction<AuthenticatedEntity | null>>;
	setEntityType: Dispatch<SetStateAction<EntityType | null>>;
	setIsLoading: Dispatch<SetStateAction<boolean>>;
	beforeLogoutCallbacks: RefObject<Set<() => void | Promise<void>>>;
}

export default function useAuthActions({ setIsAuthenticated, setEntity, setEntityType, setIsLoading, beforeLogoutCallbacks }: UseAuthActionsParams) {
	const { getRequest, postRequest, putRequest, patchRequest } = useApiService(import.meta.env.VITE_API_URL);
	const { error, success } = useNotification();
	const navigate = useNavigate();

	const checkSession = useCallback(async (): Promise<void> => {
		const response = await getRequest<{ name: string; email: string; type: EntityType }>(API_ROUTES.whoAmI);
		setIsLoading(false);
		if (!response) return;

		if (response.success && response.data) {
			setIsAuthenticated(true);
			setEntity({ name: response.data.name, email: response.data.email });
			setEntityType(response.data.type);
			success("Login successful", response.message ?? "Your session has started.");
			return;
		}

		if (!response.success && response.error) {
			setEntity(null);
			setEntityType(null);
			setIsAuthenticated(false);
		}
	}, [getRequest, setIsLoading, setIsAuthenticated, setEntity, setEntityType, success]);

	const userSignup = useCallback(
		async (values: SignupSchema): Promise<void> => {
			const response = await postRequest(API_ROUTES.user.signup, {
				name: values.name,
				email: values.email,
				password: values.password,
			});
			if (!response) return;

			if (response.success) {
				success("User signup successful", response.message ?? "Your account is ready.");
				navigate("/user/login");
				return;
			}

			if (!response.success && response.error) {
				error("User signup failed", response.error);
			}
		},
		[postRequest, success, error, navigate],
	);

	const organizationSignup = useCallback(
		async (values: OrganizationSignupSchema): Promise<void> => {
			const response = await postRequest(API_ROUTES.organization.signup, {
				userName: values.userName,
				organizationName: values.organizationName,
				domain: values.domain,
				email: values.email,
				password: values.password,
			});
			if (!response) return;

			if (response.success) {
				success("Organization signup successful", response.message ?? "Your account is ready.");
				navigate("/org/login");
				return;
			}

			if (!response.success && response.error) {
				error("Organization signup failed", response.error);
			}
		},
		[postRequest, success, error, navigate],
	);

	const login = useCallback(
		async (entityKind: EntityType, values: LoginSchema): Promise<void> => {
			const endpoint = entityKind === "user" ? API_ROUTES.user.login : API_ROUTES.organization.login;
			const response = await postRequest<AuthenticatedEntity>(endpoint, values);
			if (!response) return;

			if (response.success && response.message && response.data) {
				success("Login successful", response.message);
				setIsAuthenticated(true);
				setEntityType(entityKind);
				setEntity(response.data);
			}

			if (!response.success && response.error) {
				error("Login failed", response.error);
			}
		},
		[postRequest, success, error, setIsAuthenticated, setEntityType, setEntity],
	);

	const userLogin = useCallback((values: LoginSchema) => login("user", values), [login]);

	const organizationLogin = useCallback((values: LoginSchema) => login("organization", values), [login]);

	const logout = useCallback(async () => {
		try {
			for (const callback of beforeLogoutCallbacks.current) {
				try {
					await callback();
				} catch (cbError) {
					console.error("[Auth] Error executing beforeLogout hook:", cbError);
				}
			}

			const response = await getRequest(API_ROUTES.logout);
			if (!response) return;

			success("Logged out", response.message ?? "Your session has ended.");
		} catch (err) {
			console.error("[Auth] Logout request failed:", err);
		} finally {
			setIsAuthenticated(false);
			setEntity(null);
			setEntityType(null);
			navigate("/");
		}
	}, [beforeLogoutCallbacks, getRequest, success, setIsAuthenticated, setEntity, setEntityType, navigate]);

	const consent = useCallback(
		async (values: ConsentRequest, authorizationQuery: URLSearchParams): Promise<void> => {
			const response = await postRequest(API_ROUTES.consent, values);
			if (!response) return;

			if (!response.success && response.error) {
				error("Consent request failed", response.error);
				return;
			}

			if (!values.consent) {
				const redirectUri = authorizationQuery.get("redirect_uri");
				if (!redirectUri) {
					error("Consent request failed", "The redirect URI is missing.");
					return;
				}

				const deniedRedirect = new URL(redirectUri);
				deniedRedirect.searchParams.set("error", "access_denied");
				const state = authorizationQuery.get("state");
				if (state) deniedRedirect.searchParams.set("state", state);
				window.location.assign(deniedRedirect.toString());
				return;
			}

			success("Consent granted", response?.message ?? "Returning to the client application.");
			const redirectUrl = `${import.meta.env.VITE_API_URL}/authorize?${authorizationQuery.toString()}`;
			window.location.assign(redirectUrl);
		},
		[postRequest, success, error],
	);

	const forgotPassword = useCallback(
		async (targetEntityType: EntityType, values: ForgotPasswordSchema): Promise<boolean | undefined> => {
			const endpoint = targetEntityType === "user" ? API_ROUTES.user.forgotPassword : API_ROUTES.organization.forgotPassword;
			const response = await postRequest<undefined>(endpoint, values);
			if (!response) return;

			if (!response.success && response.error) {
				error("Unable to verify email", response.error);
				return false;
			}

			if (response.success && response.message) {
				success("Password reset link sent", response.message);
				return true;
			}
		},
		[postRequest, success, error],
	);

	const verifyEmail = useCallback(
		async (magicToken: string): Promise<{ type: EntityType } | undefined> => {
			const response = await putRequest<{ type: EntityType }>(`${API_ROUTES.verifyEmail}/${magicToken}`, {});
			if (!response) return;

			if (!response.success && response.error) {
				error("Unable to verify email", response.error);
				return;
			}

			if (response.success && response.message && response.data) {
				success("Email verified", response.message);
				return response.data;
			}
		},
		[putRequest, success, error],
	);

	const resetPassword = useCallback(
		async (magicToken: string, values: ResetPasswordSchema): Promise<{ type: EntityType } | undefined> => {
			const response = await patchRequest<{ type: EntityType }>(`${API_ROUTES.resetPassword}/${magicToken}`, values);
			if (!response) return;

			if (!response.success && response.error) {
				error("Unable to verify email", response.error);
				return;
			}

			if (response.success && response.message && response.data) {
				success("Password has been changed", response.message);
				return response.data;
			}
		},
		[patchRequest, success, error],
	);

	return {
		checkSession,
		userSignup,
		organizationSignup,
		userLogin,
		organizationLogin,
		logout,
		consent,
		forgotPassword,
		verifyEmail,
		resetPassword,
	};
}
