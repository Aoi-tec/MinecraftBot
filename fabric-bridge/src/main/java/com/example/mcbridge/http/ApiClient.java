package com.example.mcbridge.http;

import com.example.mcbridge.config.BridgeConfig;
import com.google.gson.Gson;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class ApiClient {
    private static final Logger LOGGER = LoggerFactory.getLogger("fabric-bridge");
    private static final Gson GSON = new Gson();
    private static final Duration TIMEOUT = Duration.ofSeconds(5);

    private final HttpClient http;
    private final BridgeConfig config;
    private final ExecutorService executor;

    public ApiClient(BridgeConfig config) {
        this.config = config;
        this.executor = Executors.newVirtualThreadPerTaskExecutor();
        this.http = HttpClient.newBuilder()
                .connectTimeout(TIMEOUT)
                .executor(executor)
                .build();
    }

    public void postAsync(String path, Map<String, Object> body) {
        executor.submit(() -> {
            try {
                post(path, body);
            } catch (Exception e) {
                LOGGER.warn("[Bridge] API post failed for {}: {}", path, e.getMessage());
            }
        });
    }

    private void post(String path, Map<String, Object> body) throws Exception {
        String json = GSON.toJson(body);
        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create(config.apiUrl + path))
                .timeout(TIMEOUT)
                .header("Content-Type", "application/json")
                .header("X-Bridge-Secret", config.sharedSecret)
                .header("X-Server-Id", config.serverId)
                .POST(HttpRequest.BodyPublishers.ofString(json))
                .build();

        HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
        if (response.statusCode() >= 400) {
            LOGGER.warn("[Bridge] API {} returned status {}", path, response.statusCode());
        }
    }

    public void shutdown() {
        executor.shutdown();
    }
}
