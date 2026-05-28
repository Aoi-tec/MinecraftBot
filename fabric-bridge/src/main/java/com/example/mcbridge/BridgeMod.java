package com.example.mcbridge;

import com.example.mcbridge.commands.LinkCommand;
import com.example.mcbridge.config.BridgeConfig;
import com.example.mcbridge.events.ChatEventHandler;
import com.example.mcbridge.events.PlayerEventHandler;
import com.example.mcbridge.http.ApiClient;
import com.example.mcbridge.metrics.MetricsReporter;
import net.fabricmc.api.ModInitializer;
import net.fabricmc.fabric.api.event.lifecycle.v1.ServerLifecycleEvents;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

public class BridgeMod implements ModInitializer {
    public static final Logger LOGGER = LoggerFactory.getLogger("fabric-bridge");

    private ApiClient apiClient;
    private MetricsReporter metricsReporter;

    @Override
    public void onInitialize() {
        LOGGER.info("[Bridge] Initializing Fabric Bridge Mod");

        BridgeConfig config = BridgeConfig.load();

        if (config.sharedSecret.isEmpty()) {
            LOGGER.error("[Bridge] sharedSecret is empty! Bridge events will be rejected by the API.");
        }

        apiClient = new ApiClient(config);
        metricsReporter = new MetricsReporter(config, apiClient);

        // Register event handlers
        ChatEventHandler.register(config, apiClient);
        PlayerEventHandler.register(config, apiClient);
        LinkCommand.register(config, apiClient);

        // Start metrics reporter after server starts
        ServerLifecycleEvents.SERVER_STARTED.register(server -> {
            LOGGER.info("[Bridge] Server started, beginning metrics reporting");
            metricsReporter.start(server);
        });

        // Clean shutdown
        ServerLifecycleEvents.SERVER_STOPPING.register(server -> {
            LOGGER.info("[Bridge] Server stopping, shutting down Bridge");
            metricsReporter.stop();
            apiClient.shutdown();
        });

        LOGGER.info("[Bridge] Fabric Bridge Mod initialized (serverId={})", config.serverId);
    }
}
