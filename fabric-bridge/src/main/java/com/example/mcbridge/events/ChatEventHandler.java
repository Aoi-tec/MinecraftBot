package com.example.mcbridge.events;

import com.example.mcbridge.config.BridgeConfig;
import com.example.mcbridge.http.ApiClient;
import net.fabricmc.fabric.api.message.v1.ServerMessageEvents;
import net.minecraft.server.network.ServerPlayerEntity;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;

public class ChatEventHandler {

    public static void register(BridgeConfig config, ApiClient api) {
        if (!config.features.chatEvents) return;

        ServerMessageEvents.CHAT_MESSAGE.register((message, sender, params) -> {
            ServerPlayerEntity player = sender;
            String content = message.getContent().getString();
            String uuid = player.getUuidAsString();
            String username = player.getName().getString();

            Map<String, Object> body = new LinkedHashMap<>();
            body.put("serverId", config.serverId);
            body.put("uuid", uuid);
            body.put("username", username);
            body.put("message", content);
            body.put("timestamp", Instant.now().toString());

            api.postAsync("/api/minecraft/events/chat", body);
        });
    }
}
