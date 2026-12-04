/**
 * Provides the scoring config: app defaults → local cache (app-config.json) → GET /config.
 * Offline, the cached or default values are used, so scoring always works.
 */
import { File, Paths } from 'expo-file-system';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { fetchRemoteAppConfig } from '../api/workerClient';
import { buildFunctionWordSet } from '../scoring/functionWords';
import { DEFAULT_APP_CONFIG, mergeAppConfig, type AppConfig } from './appConfig';

export type AppConfigSource = 'defaults' | 'cache' | 'remote';

interface AppConfigContextValue {
  appConfig: AppConfig;
  functionWordSet: ReadonlySet<string>;
  configSource: AppConfigSource;
}

const CONFIG_CACHE_FILE_NAME = 'app-config.json';
const AppConfigContext = createContext<AppConfigContextValue | null>(null);

async function readCachedConfig(): Promise<unknown> {
  try {
    const cacheFile = new File(Paths.document, CONFIG_CACHE_FILE_NAME);
    return cacheFile.exists ? JSON.parse(await cacheFile.text()) : null;
  } catch {
    return null;
  }
}

async function writeCachedConfig(remoteConfig: AppConfig): Promise<void> {
  try {
    await new File(Paths.document, CONFIG_CACHE_FILE_NAME).write(JSON.stringify(remoteConfig));
  } catch {
    // cache is optional
  }
}

export function AppConfigProvider({ children }: { children: ReactNode }) {
  const [appConfig, setAppConfig] = useState<AppConfig>(DEFAULT_APP_CONFIG);
  const [configSource, setConfigSource] = useState<AppConfigSource>('defaults');

  useEffect(() => {
    let isStillMounted = true;
    readCachedConfig()
      .then((cachedConfig) => {
        if (isStillMounted && cachedConfig) {
          setAppConfig(mergeAppConfig(cachedConfig));
          setConfigSource('cache');
        }
        return fetchRemoteAppConfig();
      })
      .then((remoteConfig) => {
        if (!isStillMounted || !remoteConfig) return;
        const mergedConfig = mergeAppConfig(remoteConfig);
        setAppConfig(mergedConfig);
        setConfigSource('remote');
        void writeCachedConfig(mergedConfig);
      });
    return () => {
      isStillMounted = false;
    };
  }, []);

  const contextValue = useMemo<AppConfigContextValue>(
    () => ({ appConfig, functionWordSet: buildFunctionWordSet(appConfig.functionWords), configSource }),
    [appConfig, configSource],
  );
  return <AppConfigContext.Provider value={contextValue}>{children}</AppConfigContext.Provider>;
}

export function useAppConfig(): AppConfigContextValue {
  const contextValue = useContext(AppConfigContext);
  if (!contextValue) throw new Error('useAppConfig must be used inside AppConfigProvider');
  return contextValue;
}
