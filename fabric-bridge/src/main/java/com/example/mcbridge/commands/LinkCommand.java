package com.example.mcbridge.commands;

import com.example.mcbridge.config.BridgeConfig;
import com.example.mcbridge.http.ApiClient;
import com.mojang.brigadier.arguments.StringArgumentType;
import net.fabricmc.fabric.api.command.v2.CommandRegistrationCallback;
import net.minecraft.server.command.CommandManager;
import net.minecraft.server.command.ServerCommandSource;
import net.minecraft.server.network.ServerPlayerEntity;
import net.minecraft.text.Text;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;

public class LinkCommand {

    public static void register(BridgeConfig config, ApiClient api) {
        if (!config.features.linkCommand) return;

        CommandRegistrationCallback.EVENT.register((dispatcher, registryAccess, environment) -> {
            dispatcher.register(
                CommandManager.literal("link")
                    .then(CommandManager.argument("code", StringArgumentType.word())
                        .executes(ctx -> {
                            ServerCommandSource source = ctx.getSource();
                            ServerPlayerEntity player = source.getPlayer();
                            if (player == null) {
                                source.sendError(Text.literal("このコマンドはプレイヤーのみ実行できます"));
                                return 0;
                            }

                            String code = StringArgumentType.getString(ctx, "code").toUpperCase();
                            String uuid = player.getUuidAsString();
                            String username = player.getName().getString();

                            Map<String, Object> body = new LinkedHashMap<>();
                            body.put("serverId", config.serverId);
                            body.put("uuid", uuid);
                            body.put("username", username);
                            body.put("code", code);
                            body.put("timestamp", Instant.now().toString());

                            api.postAsync("/api/minecraft/events/link", body);

                            player.sendMessage(
                                Text.literal("§e[Bot] 連携コードを確認中です..."),
                                false
                            );
                            return 1;
                        })
                    )
            );
        });
    }
}
