package com.example.mcbridge.config;

import com.google.gson.Gson;
import com.google.gson.JsonObject;
import net.fabricmc.loader.api.FabricLoader;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;

public class BridgeConfig {
    private static final Logger LOGGER = LoggerFactory.getLogger("fabric-bridge");
    private static final Gson GSON = new Gson();

    public final String serverId;
    public final String apiUrl;
    public final String sharedSecret;
    public final Features features;
    public final int metricsIntervalSeconds;

    public static class Features {
        public boolean chatEvents = true;
        public boolean joinLeaveEvents = true;
        public boolean linkCommand = true;
        public boolean metrics = true;
    }

    private BridgeConfig(String serverId, String apiUrl, String sharedSecret,
                         Features features, int metricsIntervalSeconds) {
        this.serverId = serverId;
        this.apiUrl = apiUrl;
        this.sharedSecret = sharedSecret;
        this.features = features;
        this.metricsIntervalSeconds = metricsIntervalSeconds;
    }

    public static BridgeConfig load() {
        Path configPath = FabricLoader.getInstance().getConfigDir().resolve("bridge.json");

        // Copy default config if not present
        if (!Files.exists(configPath)) {
            try (InputStream in = BridgeConfig.class.getResourceAsStream("/bridge.json")) {
                if (in != null) {
                    Files.copy(in, configPath);
                    LOGGER.info("[Bridge] Created default bridge.json at {}", configPath);
                }
            } catch (IOException e) {
                LOGGER.error("[Bridge] Failed to create default config", e);
            }
        }

        JsonObject json = new JsonObject();
        try (Reader reader = new FileReader(configPath.toFile(), StandardCharsets.UTF_8)) {
            json = GSON.fromJson(reader, JsonObject.class);
        } catch (IOException e) {
            LOGGER.error("[Bridge] Failed to read bridge.json, using defaults", e);
        }

        String serverId = getStr(json, "serverId", "main");
        String apiUrl = getStr(json, "apiUrl", "http://127.0.0.1:3000");
        String secretEnvKey = getStr(json, "sharedSecretEnv", "MC_BRIDGE_SHARED_SECRET");
        String secretFilePath = getStr(json, "sharedSecretFile", "/run/secrets/mc_bridge_secret");
        int metricsInterval = json.has("metricsIntervalSeconds")
                ? json.get("metricsIntervalSeconds").getAsInt() : 10;

        Features features = new Features();
        if (json.has("features")) {
            JsonObject f = json.getAsJsonObject("features");
            if (f.has("chatEvents")) features.chatEvents = f.get("chatEvents").getAsBoolean();
            if (f.has("joinLeaveEvents")) features.joinLeaveEvents = f.get("joinLeaveEvents").getAsBoolean();
            if (f.has("linkCommand")) features.linkCommand = f.get("linkCommand").getAsBoolean();
            if (f.has("metrics")) features.metrics = f.get("metrics").getAsBoolean();
        }

        // Resolve shared secret: env > secret file > (not from config)
        String sharedSecret = resolveSecret(secretEnvKey, secretFilePath);
        if (sharedSecret == null || sharedSecret.isBlank()) {
            LOGGER.error("[Bridge] sharedSecret could not be resolved. Set env var {} or file {}",
                    secretEnvKey, secretFilePath);
            sharedSecret = "";
        }

        return new BridgeConfig(serverId, apiUrl, sharedSecret, features, metricsInterval);
    }

    private static String resolveSecret(String envKey, String filePath) {
        // 1. Environment variable
        String fromEnv = System.getenv(envKey);
        if (fromEnv != null && !fromEnv.isBlank()) {
            LOGGER.info("[Bridge] Loaded sharedSecret from env var {}", envKey);
            return fromEnv.trim();
        }

        // 2. Secret file
        try {
            Path p = Path.of(filePath);
            if (Files.exists(p)) {
                String content = Files.readString(p, StandardCharsets.UTF_8).trim();
                if (!content.isBlank()) {
                    LOGGER.info("[Bridge] Loaded sharedSecret from file {}", filePath);
                    return content;
                }
            }
        } catch (IOException e) {
            LOGGER.warn("[Bridge] Could not read secret file {}: {}", filePath, e.getMessage());
        }

        return null;
    }

    private static String getStr(JsonObject json, String key, String defaultVal) {
        return json.has(key) ? json.get(key).getAsString() : defaultVal;
    }
}
