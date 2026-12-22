package local.eclipse.meter;

import java.lang.reflect.Method;
import java.util.HashMap;
import java.util.Map;
import net.minecraft.client.Minecraft;
import net.minecraft.client.Options;
import net.minecraft.client.multiplayer.ClientLevel;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.EntityType;
import net.minecraftforge.fml.ModList;

/** Condicoes do jogo que explicam o desempenho (nomes SRG do Minecraft 1.20.1). So roda na thread de video. */
final class GameContext {
    private static Method apiGet, apiInUse, packName;
    private static boolean irisChecked;

    static String read() {
        Minecraft mc = Minecraft.m_91087_();          // getInstance
        ClientLevel level = mc.f_91073_;              // level
        if (level == null) return "";
        Options o = mc.f_91066_;                      // options
        StringBuilder b = new StringBuilder(256);
        b.append(",\"shader\":\"").append(EclipseMeter.clean(shader(), 60)).append('"');
        b.append(",\"rd\":").append(o.m_231984_().m_231551_());   // renderDistance
        b.append(",\"sd\":").append(o.m_232001_().m_231551_());   // simulationDistance
        b.append(",\"cap\":").append(o.m_232035_().m_231551_());  // framerateLimit (260 = sem limite)
        b.append(",\"vsync\":").append(o.m_231817_().m_231551_());
        b.append(",\"w\":").append(mc.m_91268_().m_85441_()).append(",\"h\":").append(mc.m_91268_().m_85442_());
        b.append(",\"paused\":").append(mc.m_91104_());
        b.append(",\"dim\":\"").append(EclipseMeter.clean(level.m_46472_().m_135782_().toString(), 60)).append('"');
        b.append(",\"chunks\":").append(mc.f_91060_.m_109821_()); // levelRenderer.countRenderedChunks
        Map<EntityType<?>, Integer> count = new HashMap<>();
        int total = 0;
        for (Entity e : level.m_104735_()) { total++; count.merge(e.m_6095_(), 1, Integer::sum); }
        b.append(",\"ents\":").append(total).append(",\"top\":\"");
        for (int i = 0; i < 3; i++) {
            EntityType<?> best = null; int n = 0;
            for (Map.Entry<EntityType<?>, Integer> e : count.entrySet()) if (e.getValue() > n) { n = e.getValue(); best = e.getKey(); }
            if (best == null) break;
            count.remove(best);
            b.append(i == 0 ? "" : ", ").append(n).append("x ").append(EclipseMeter.clean(EntityType.m_20613_(best).toString(), 40));
        }
        return b.append("\",\"mods\":").append(ModList.get().size()).toString();
    }

    private static String shader() {
        if (!irisChecked) {
            irisChecked = true;
            try {
                Class<?> api = Class.forName("net.irisshaders.iris.api.v0.IrisApi");
                apiGet = api.getMethod("getInstance"); apiInUse = api.getMethod("isShaderPackInUse");
                packName = Class.forName("net.irisshaders.iris.Iris").getMethod("getCurrentPackName");
            } catch (ReflectiveOperationException | LinkageError none) { apiInUse = null; }
        }
        if (apiInUse == null) return "sem Oculus";
        try { return (Boolean) apiInUse.invoke(apiGet.invoke(null)) ? String.valueOf(packName == null ? "ligado" : packName.invoke(null)) : "desligado"; }
        catch (ReflectiveOperationException | RuntimeException e) { return "desconhecido"; }
    }
}
