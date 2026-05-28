package com.example.mcbridge.metrics;

import com.example.mcbridge.config.BridgeConfig;
import com.example.mcbridge.http.ApiClient;
import net.minecraft.server.MinecraftServer;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;

public class MetricsReporter {
    private final BridgeConfig config;
    private final ApiClient api;
    private ScheduledExecutorService scheduler;
    private ScheduledFuture<?> task;
    private MinecraftServer server;

    public MetricsReporter(BridgeConfig config, ApiClient api) {
        this.config = config;
        this.api = api;
    }

    public void start(MinecraftServer server) {
        if (!config.features.metrics) return;

        this.server = server;
        this.scheduler = Executors.newSingleThreadScheduledExecutor(r -> {
            Thread t = new Thread(r, "bridge-metrics");
            t.setDaemon(true);
            return t;
        });

        int interval = config.metricsIntervalSeconds;
        task = scheduler.scheduleAtFixedRate(this::report, interval, interval, TimeUnit.SECONDS);
    }

    private void report() {
        if (server == null) return;

        // TPS: average over last 100 ticks
        double[] recentTps = server.getTickManager().getAverageTps();
        double tps = recentTps != null && recentTps.length > 0 ? recentTps[0] : 20.0;
        tps = Math.min(tps, 20.0);

        // MSPT: milliseconds per tick
        long avgTickTimeNs = server.getAverageNanosPerTick();
        double mspt = avgTickTimeNs / 1_000_000.0;

        int players = server.getCurrentPlayerCount();

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("serverId", config.serverId);
        body.put("tps", Math.round(tps * 100.0) / 100.0);
        body.put("mspt", Math.round(mspt * 100.0) / 100.0);
        body.put("players", players);
        body.put("timestamp", Instant.now().toString());

        api.postAsync("/api/minecraft/events/metrics", body);
    }

    public void stop() {
        if (task != null) task.cancel(false);
        if (scheduler != null) scheduler.shutdown();
    }
}
