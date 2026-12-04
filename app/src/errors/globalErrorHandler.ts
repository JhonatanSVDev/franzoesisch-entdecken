/**
 * Records uncaught JavaScript errors in the local error log before React Native's own handler runs.
 */
import { recordAppError } from '../persistence/errorLogRepository';

type GlobalErrorHandler = (thrownError: unknown, isFatal?: boolean) => void;
interface ReactNativeErrorUtils {
  getGlobalHandler: () => GlobalErrorHandler;
  setGlobalHandler: (errorHandler: GlobalErrorHandler) => void;
}

let isInstalled = false;

export function installGlobalErrorHandler(): void {
  const errorUtils = (globalThis as { ErrorUtils?: ReactNativeErrorUtils }).ErrorUtils;
  if (isInstalled || !errorUtils) return;
  isInstalled = true;
  const previousHandler = errorUtils.getGlobalHandler();
  errorUtils.setGlobalHandler((thrownError, isFatal) => {
    recordAppError(isFatal ? 'fatal' : 'uncaught', thrownError);
    previousHandler(thrownError, isFatal);
  });
}
