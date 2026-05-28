package com.example.mcbridge.events;

import com.example.mcbridge.config.BridgeConfig;
import com.example.mcbridge.http.ApiClient;
import net.fabricmc.fabric.api.networking.v1.ServerPlayConnectionEvents;
import net.minecraft.server.network.ServerPlayerEntity;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;

public class PlayerEventHandler {

    public static void register(BridgeConfig config, ApiClient api) {
        if (!config.features.joinLeaveEvents) return;

        ServerPlayConnectionEvents.JOIN.register((handler, sender, server) -> {
            ServerPlayerEntity player = handler.getPlayer();
            api.postAsync("/api/minecraft/events/join", buildPayload(config.serverId, player));
        });

        ServerPlayConnectionEvents.DISCONNECT.register((handler, server) -> {
            ServerPlayerEntity player = handler.getPlayer();
            api.postAsync("/api/minecraft/events/leave", buildPayload(config.serverId, player));
        });
    }

    private static Map<String, Object> buildPayload(String serverId, ServerPlayerEntity player) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("serverId", serverId);
        body.put("uuid", player.getUuidAsString());
        body.put("username", player.getName().getString());
        body.put("timestamp", Instant.now().toString());
        return body;
    }
}
