import java.io.BufferedOutputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileDescriptor;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.PrintStream;
import java.lang.management.ManagementFactory;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.DirectoryStream;
import java.nio.file.FileVisitResult;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.SimpleFileVisitor;
import java.nio.file.StandardCopyOption;
import java.nio.file.attribute.BasicFileAttributes;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.TimeUnit;

/**
 * 模型工具（纯 Java、无需编译 jar，源码模式运行）：
 *   java -Dfile.encoding=UTF-8 ModelAdvisor.java advise   <catalog.json> <baseDir>
 *   java -Dfile.encoding=UTF-8 ModelAdvisor.java download <catalog.json> <baseDir> <modelId> <cancelFlagPath>
 *   java -Dfile.encoding=UTF-8 ModelAdvisor.java clean    <catalog.json> <baseDir>
 *
 * advise  : 检测本机配置（CPU/内存/GPU 显存/磁盘），按类别给每个模型打分并选出最优推荐
 * download: 下载模型到 <baseDir>/models/<dest>，每 200ms 输出一行进度 JSON；检测到取消标记即中止并删掉本次残留
 * clean   : 清理未下载完整的模型目录、.partial 半成品与空目录
 */
public class ModelAdvisor {
    static final long MB = 1024L * 1024L;
    static PrintStream out;

    public static void main(String[] args) {
        try {
            out = new PrintStream(new BufferedOutputStream(new FileOutputStream(FileDescriptor.out), 1 << 16), false, "UTF-8");
            if (args.length == 0) { out.println(errJson("缺少命令")); out.flush(); System.exit(2); }
            switch (args[0]) {
                case "advise" -> cmdAdvise(args);
                case "download" -> cmdDownload(args);
                case "clean" -> cmdClean(args);
                default -> { out.println(errJson("未知命令: " + args[0])); out.flush(); System.exit(2); }
            }
        } catch (Throwable t) {
            try {
                if (out == null) out = new PrintStream(new FileOutputStream(FileDescriptor.out), true, "UTF-8");
                String m = t.getMessage() == null ? t.toString() : t.getMessage();
                out.println(errJson(m));
                out.flush();
            } catch (Exception ignored) {}
            System.exit(1);
        }
    }

    // ==================== advise：检测 + 打分推荐 ====================

    static void cmdAdvise(String[] args) throws Exception {
        if (args.length < 3) throw new IllegalArgumentException("用法: advise <catalog> <baseDir>");
        Map<String, Object> cat = readCatalog(args[1]);
        File baseDir = new File(args[2]);
        Map<String, Object> hw = probeHardware(baseDir);
        long memTotal = ((Number) hw.get("memTotalMb")).longValue();
        long vram = ((Number) hw.get("vramMb")).longValue();
        long baseFree = ((Number) hw.get("baseFreeMb")).longValue();
        File dlRoot = new File(baseDir, "models");

        List<Map<String, Object>> results = new ArrayList<>();
        for (Object mo : list(cat.get("models"))) {
            Map<String, Object> m = obj(mo);
            long minRam = lng(m, "minRamMb", 0), recRam = lng(m, "recRamMb", 0);
            long minVram = lng(m, "minVramMb", 0), recVram = lng(m, "recVramMb", 0);
            long sizeMb = lng(m, "sizeMb", 0), quality = lng(m, "quality", 50);
            String localDir = str(m, "localDir");
            String dest = str(m, "dest");

            List<String> rels = new ArrayList<>();
            for (Object fo : list(m.get("files"))) rels.add(str(obj(fo), "path"));
            if (rels.isEmpty()) for (Object co : list(m.get("checkFiles"))) rels.add(String.valueOf(co));

            boolean installed = false;
            String installedPath = "";
            if (!localDir.isEmpty() && allExist(new File(baseDir, localDir), rels)) {
                installed = true; installedPath = localDir;
            }
            if (!installed && !dest.isEmpty() && allExist(new File(dlRoot, dest), rels)) {
                installed = true; installedPath = "models/" + dest;
            }

            List<String> reasons = new ArrayList<>();
            double diskFactor = 1.0;
            long need = Math.round(sizeMb * 1.15);
            if (sizeMb > 0 && baseFree < need) {
                diskFactor = 0.0;
                reasons.add("磁盘剩余不足：需要约 " + need + " MB，当前 " + baseFree + " MB");
            }

            double ramFactor;
            if (memTotal >= recRam) { ramFactor = 1.0; reasons.add("内存 " + fmtSize(memTotal) + " 满足推荐配置"); }
            else if (memTotal >= minRam) { ramFactor = 0.85; reasons.add("内存 " + fmtSize(memTotal) + " 刚好够用（推荐 " + fmtSize(recRam) + "）"); }
            else { ramFactor = 0.3; reasons.add("内存偏小：至少需 " + fmtSize(minRam) + "，本机 " + fmtSize(memTotal)); }

            double vramFactor = 1.0;
            if (recVram > 0) {
                if (vram >= recVram) { vramFactor = 1.0; reasons.add("显存 " + fmtSize(vram) + " 足够"); }
                else if (vram > 0 && vram >= minVram) { vramFactor = 0.85; reasons.add("显存 " + fmtSize(vram) + " 刚好够用"); }
                else if (vram > 0) { vramFactor = 0.65; reasons.add("显存 " + fmtSize(vram) + " 偏小，会走 CPU/部分卸载，速度偏慢"); }
                else { vramFactor = clamp(0.9 - sizeMb / 2500.0, 0.3, 0.8); reasons.add("未检测到独显，走 CPU 推理，速度偏慢"); }
            }

            int score = (int) Math.round(quality * ramFactor * vramFactor * diskFactor);
            String runLevel;
            if (diskFactor == 0) runLevel = "unsupported";
            else if (memTotal < minRam) runLevel = "risky";
            else if (recVram > 0 && vram < minVram) runLevel = "slow";
            else if (memTotal < recRam || (recVram > 0 && vram < recVram)) runLevel = "tight";
            else runLevel = "smooth";

            Map<String, Object> r = new LinkedHashMap<>();
            r.put("id", str(m, "id"));
            r.put("name", str(m, "name"));
            r.put("category", str(m, "category"));
            r.put("params", str(m, "params"));
            r.put("sizeMb", sizeMb);
            r.put("quality", quality);
            r.put("minRamMb", minRam);
            r.put("recRamMb", recRam);
            r.put("minVramMb", minVram);
            r.put("recVramMb", recVram);
            r.put("note", str(m, "note"));
            r.put("installed", installed);
            r.put("installedPath", installedPath);
            r.put("dest", dest);
            r.put("score", score);
            r.put("runLevel", runLevel);
            r.put("reasons", reasons);
            r.put("canDownload", !installed && !rels.isEmpty() && !dest.isEmpty());
            results.add(r);
        }

        // 每类选分数最高（同分取质量高）的为推荐
        Map<String, Map<String, Object>> bestByCat = new LinkedHashMap<>();
        for (Map<String, Object> r : results) {
            String c = str(r, "category");
            if (lng(r, "score", 0) <= 0) continue;
            Map<String, Object> cur = bestByCat.get(c);
            if (cur == null || lng(r, "score", 0) > lng(cur, "score", 0)
                    || (lng(r, "score", 0) == lng(cur, "score", 0) && lng(r, "quality", 0) > lng(cur, "quality", 0))) {
                bestByCat.put(c, r);
            }
        }
        List<Object> catsOut = new ArrayList<>();
        for (Object co : list(cat.get("categories"))) {
            Map<String, Object> cm = obj(co);
            Map<String, Object> bo = bestByCat.get(str(cm, "id"));
            Map<String, Object> o = new LinkedHashMap<>();
            o.put("id", str(cm, "id"));
            o.put("name", str(cm, "name"));
            o.put("desc", str(cm, "desc"));
            o.put("bestModelId", bo == null ? "" : str(bo, "id"));
            o.put("bestName", bo == null ? "" : str(bo, "name"));
            o.put("bestScore", bo == null ? 0 : lng(bo, "score", 0));
            catsOut.add(o);
        }
        for (Map<String, Object> r : results) {
            Map<String, Object> bo = bestByCat.get(str(r, "category"));
            r.put("recommend", bo == r);
        }

        Map<String, Object> root = new LinkedHashMap<>();
        root.put("type", "advise");
        root.put("hardware", hw);
        root.put("categories", catsOut);
        root.put("models", results);
        out.println(toJson(root));
        out.flush();
    }

    // ==================== download：流式下载 + 取消清理 ====================

    static void cmdDownload(String[] args) throws Exception {
        if (args.length < 5) throw new IllegalArgumentException("用法: download <catalog> <baseDir> <modelId> <cancelFlag>");
        Map<String, Object> cat = readCatalog(args[1]);
        File baseDir = new File(args[2]);
        String modelId = args[3];
        File cancelFlag = new File(args[4]);

        Map<String, Object> model = null;
        for (Object mo : list(cat.get("models"))) {
            Map<String, Object> m = obj(mo);
            if (str(m, "id").equals(modelId)) { model = m; break; }
        }
        if (model == null) { emitResult("error", modelId, "模型不存在: " + modelId, null); return; }

        List<Object> files = list(model.get("files"));
        String dest = str(model, "dest");
        if (files.isEmpty() || dest.isEmpty()) { emitResult("error", modelId, "该模型没有可下载的文件", null); return; }

        File dlRoot = new File(baseDir, "models");
        File destDir = new File(dlRoot, dest);

        if (allExist(destDir, paths(files))) { emitResult("already", modelId, "模型已存在", "models/" + dest); return; }

        // 清掉上次可能的残留，再开始
        deleteRecursively(destDir);
        if (!destDir.mkdirs() && !destDir.isDirectory()) { emitResult("error", modelId, "无法创建目录: " + destDir, null); return; }

        long estTotal = Math.max(1, lng(model, "sizeMb", 0)) * MB;
        HttpClient client = HttpClient.newBuilder()
                .followRedirects(HttpClient.Redirect.NORMAL)
                .connectTimeout(Duration.ofSeconds(20))
                .build();
        long doneAll = 0;
        long lastEmit = 0;
        try {
            for (int fi = 0; fi < files.size(); fi++) {
                Map<String, Object> f = obj(files.get(fi));
                String url = str(f, "url");
                String rel = str(f, "path");
                File target = new File(destDir, rel);
                File parent = target.getParentFile();
                if (parent != null && !parent.isDirectory() && !parent.mkdirs()) throw new IOException("无法创建目录 " + parent);
                File part = new File(target.getPath() + ".partial");

                if (cancelFlag.exists()) {
                    deleteRecursively(destDir);
                    emitResult("cancelled", modelId, "已取消，残留已清理", null);
                    return;
                }

                HttpRequest req = HttpRequest.newBuilder(URI.create(url))
                        .timeout(Duration.ofSeconds(60))
                        .header("User-Agent", "ModelAdvisor/1.0")
                        .GET().build();
                HttpResponse<InputStream> resp = client.send(req, HttpResponse.BodyHandlers.ofInputStream());
                if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
                    try { resp.body().close(); } catch (Exception ignored) {}
                    throw new IOException("HTTP " + resp.statusCode() + "：" + url);
                }
                long fileTotal = resp.headers().firstValueAsLong("content-length").orElse(-1L);
                long fileDone = 0;
                boolean cancelled = false;
                try (InputStream in = resp.body(); OutputStream fo = new BufferedOutputStream(new FileOutputStream(part), 1 << 16)) {
                    byte[] buf = new byte[65536];
                    int n;
                    while ((n = in.read(buf)) > 0) {
                        if (cancelFlag.exists()) { cancelled = true; break; }
                        fo.write(buf, 0, n);
                        fileDone += n;
                        doneAll += n;
                        long now = System.currentTimeMillis();
                        if (now - lastEmit >= 200) {
                            lastEmit = now;
                            emitProgress(modelId, fi, files.size(), rel, fileDone, fileTotal, doneAll, estTotal);
                        }
                    }
                }
                if (cancelled) {
                    deleteRecursively(destDir);
                    emitResult("cancelled", modelId, "已取消，残留已清理", null);
                    return;
                }
                if (cancelFlag.exists()) {
                    deleteRecursively(destDir);
                    emitResult("cancelled", modelId, "已取消，残留已清理", null);
                    return;
                }
                if (fileTotal > 0 && fileDone != fileTotal) {
                    throw new IOException("文件下载不完整: " + rel + "（" + fileDone + "/" + fileTotal + "）");
                }
                Files.move(part.toPath(), target.toPath(), StandardCopyOption.REPLACE_EXISTING);
                emitProgress(modelId, fi, files.size(), rel, fileDone, fileTotal, doneAll, estTotal);
            }
            emitResult("done", modelId, "下载完成", "models/" + dest);
        } catch (Exception e) {
            try { deleteRecursively(destDir); } catch (Exception ignored) {}
            String msg = e.getMessage() == null ? e.toString() : e.getMessage();
            emitResult("error", modelId, msg, null);
        }
    }

    static void emitProgress(String modelId, int fi, int fileCount, String file, long fileDone, long fileTotal, long doneBytes, long totalBytes) {
        Map<String, Object> p = new LinkedHashMap<>();
        p.put("type", "progress");
        p.put("modelId", modelId);
        p.put("fileIndex", fi);
        p.put("fileCount", fileCount);
        p.put("file", file);
        p.put("fileDone", fileDone);
        p.put("fileTotal", fileTotal);
        p.put("doneBytes", doneBytes);
        p.put("totalBytes", totalBytes);
        out.println(toJson(p));
        out.flush();
    }

    static void emitResult(String status, String modelId, String msg, String dir) {
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("type", "result");
        r.put("status", status);
        r.put("modelId", modelId);
        if (msg != null) r.put("message", msg);
        if (dir != null) r.put("dir", dir);
        out.println(toJson(r));
        out.flush();
    }

    // ==================== clean：清理残留 ====================

    static void cmdClean(String[] args) throws Exception {
        if (args.length < 3) throw new IllegalArgumentException("用法: clean <catalog> <baseDir>");
        Map<String, Object> cat = readCatalog(args[1]);
        File baseDir = new File(args[2]);
        File dlRoot = new File(baseDir, "models");
        List<String> removed = new ArrayList<>();
        if (!dlRoot.isDirectory()) { emitClean(removed); return; }

        // 1) 可下载模型目录但文件不全 → 整个目录是残留，删掉
        for (Object mo : list(cat.get("models"))) {
            Map<String, Object> m = obj(mo);
            String dest = str(m, "dest");
            if (dest.isEmpty()) continue;
            File d = new File(dlRoot, dest);
            if (!d.isDirectory()) continue;
            List<String> rels = paths(list(m.get("files")));
            if (rels.isEmpty()) continue;
            if (!allExist(d, rels)) {
                deleteRecursively(d);
                removed.add("models/" + dest);
            }
        }

        // 2) 剩余目录里扫 .partial 和空目录
        final Path root = dlRoot.toPath();
        Files.walkFileTree(root, new SimpleFileVisitor<Path>() {
            @Override
            public FileVisitResult visitFile(Path file, BasicFileAttributes attrs) throws IOException {
                if (file.getFileName().toString().endsWith(".partial")) {
                    Files.deleteIfExists(file);
                    removed.add(root.relativize(file).toString().replace('\\', '/'));
                }
                return FileVisitResult.CONTINUE;
            }

            @Override
            public FileVisitResult postVisitDirectory(Path dir, IOException exc) throws IOException {
                if (!dir.equals(root)) {
                    try (DirectoryStream<Path> ds = Files.newDirectoryStream(dir)) {
                        if (!ds.iterator().hasNext()) {
                            Files.deleteIfExists(dir);
                            removed.add("models/" + root.relativize(dir).toString().replace('\\', '/') + "/");
                        }
                    }
                }
                return FileVisitResult.CONTINUE;
            }
        });
        emitClean(removed);
    }

    static void emitClean(List<String> removed) {
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("type", "result");
        r.put("status", "cleaned");
        r.put("removed", removed);
        out.println(toJson(r));
        out.flush();
    }

    // ==================== 硬件检测 ====================

    static Map<String, Object> probeHardware(File baseDir) {
        Map<String, Object> hw = new LinkedHashMap<>();
        boolean win = System.getProperty("os.name", "").toLowerCase(Locale.ROOT).contains("win");
        hw.put("os", (System.getProperty("os.name", "") + " " + System.getProperty("os.version", "")).trim());
        hw.put("arch", System.getProperty("os.arch", ""));

        int logical = Runtime.getRuntime().availableProcessors();
        long memTotal = 0, memFree = 0;
        java.lang.management.OperatingSystemMXBean ox = ManagementFactory.getOperatingSystemMXBean();
        if (ox instanceof com.sun.management.OperatingSystemMXBean sx) {
            memTotal = sx.getTotalMemorySize() / MB;
            memFree = sx.getFreeMemorySize() / MB;
        }

        String cpuName = System.getenv("PROCESSOR_IDENTIFIER") == null ? "" : System.getenv("PROCESSOR_IDENTIFIER");
        int physicalCores = 0;
        List<Map<String, Object>> gpus = new ArrayList<>();

        if (win) {
            String ps = "[Console]::OutputEncoding=[Text.UTF8Encoding]::new(); "
                    + "$c=Get-CimInstance Win32_Processor | Select-Object -First 1; "
                    + "Write-Output ('CPU|'+$c.Name+'|'+$c.NumberOfCores); "
                    + "Get-CimInstance Win32_VideoController | ForEach-Object { Write-Output ('GPU|'+$_.Name+'|'+$_.AdapterRAM) }";
            String res = runCmd(9000, "powershell", "-NoLogo", "-NoProfile", "-NonInteractive", "-Command", ps);
            for (String line : res.split("\\R")) {
                String[] p = line.split("\\|", -1);
                if (p.length >= 2 && p[0].equals("CPU")) {
                    if (!p[1].isBlank()) cpuName = p[1].trim();
                    if (p.length > 2) { try { physicalCores = Integer.parseInt(p[2].trim()); } catch (Exception ignored) {} }
                } else if (p.length >= 2 && p[0].equals("GPU")) {
                    String name = p[1].trim();
                    if (name.isEmpty() || name.toLowerCase(Locale.ROOT).contains("microsoft basic")
                            || name.toLowerCase(Locale.ROOT).contains("remote desktop")
                            || name.toLowerCase(Locale.ROOT).contains("orayidd")
                            || name.toLowerCase(Locale.ROOT).contains("idddriver")) continue;
                    long raw = 0;
                    if (p.length > 2) { try { raw = Long.parseLong(p[2].trim()); } catch (Exception ignored) {} }
                    long vramMb = raw > 0 ? raw / MB : 0;
                    Map<String, Object> g = new LinkedHashMap<>();
                    g.put("name", name);
                    g.put("vramMb", vramMb);
                    gpus.add(g);
                }
            }
        }

        // nvidia-smi 能给出准确显存（Win32 AdapterRAM 对 4GB 以上会溢出）
        String nv = runCmd(5000, "nvidia-smi", "--query-gpu=name,memory.total", "--format=csv,noheader,nounits");
        if (nv.isBlank()) nv = runCmd(5000, "C:\\Windows\\System32\\nvidia-smi.exe", "--query-gpu=name,memory.total", "--format=csv,noheader,nounits");
        if (!nv.isBlank()) {
            List<Map<String, Object>> nvGpus = new ArrayList<>();
            for (String line : nv.split("\\R")) {
                String t = line.trim();
                int idx = t.lastIndexOf(',');
                if (idx <= 0) continue;
                String name = t.substring(0, idx).trim();
                long vramMb = 0;
                try { vramMb = Math.round(Double.parseDouble(t.substring(idx + 1).trim())); } catch (Exception ignored) {}
                Map<String, Object> g = new LinkedHashMap<>();
                g.put("name", name);
                g.put("vramMb", vramMb);
                nvGpus.add(g);
            }
            for (Map<String, Object> ng : nvGpus) {
                String nn = String.valueOf(ng.get("name")).toLowerCase(Locale.ROOT);
                boolean matched = false;
                for (Map<String, Object> g : gpus) {
                    String gn = String.valueOf(g.get("name")).toLowerCase(Locale.ROOT);
                    if (gn.contains(nn) || nn.contains(gn)) { g.put("vramMb", ng.get("vramMb")); matched = true; break; }
                }
                if (!matched) gpus.add(ng);
            }
        }

        long bestVram = 0;
        for (Map<String, Object> g : gpus) bestVram = Math.max(bestVram, ((Number) g.get("vramMb")).longValue());

        List<Map<String, Object>> disks = new ArrayList<>();
        for (File r : File.listRoots()) {
            try {
                if (r.getTotalSpace() <= 0) continue;
                Map<String, Object> d = new LinkedHashMap<>();
                d.put("root", r.getPath().replace('\\', '/'));
                d.put("totalMb", r.getTotalSpace() / MB);
                d.put("freeMb", r.getUsableSpace() / MB);
                disks.add(d);
            } catch (Exception ignored) {}
        }
        long baseFree = 0, baseTotal = 0;
        try { baseFree = baseDir.getUsableSpace() / MB; baseTotal = baseDir.getTotalSpace() / MB; } catch (Exception ignored) {}

        hw.put("cpu", cpuName);
        hw.put("cores", physicalCores > 0 ? physicalCores : logical);
        hw.put("logical", logical);
        hw.put("memTotalMb", memTotal);
        hw.put("memFreeMb", memFree);
        hw.put("gpus", gpus);
        hw.put("vramMb", bestVram);
        hw.put("disks", disks);
        hw.put("baseFreeMb", baseFree);
        hw.put("baseTotalMb", baseTotal);
        hw.put("basePath", baseDir.getAbsolutePath().replace('\\', '/'));
        return hw;
    }

    static String runCmd(long timeoutMs, String... cmd) {
        try {
            ProcessBuilder pb = new ProcessBuilder(cmd);
            pb.redirectErrorStream(true);
            Process p = pb.start();
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            Thread t = new Thread(() -> {
                try (InputStream in = p.getInputStream()) {
                    byte[] b = new byte[4096];
                    int n;
                    while ((n = in.read(b)) > 0) bos.write(b, 0, n);
                } catch (IOException ignored) {}
            });
            t.setDaemon(true);
            t.start();
            boolean fin = p.waitFor(timeoutMs, TimeUnit.MILLISECONDS);
            if (!fin) p.destroyForcibly();
            t.join(500);
            return bos.toString(StandardCharsets.UTF_8);
        } catch (Exception e) {
            return "";
        }
    }

    // ==================== 通用工具 ====================

    static String fmtSize(long mb) {
        if (mb >= 1024) {
            double g = mb / 1024.0;
            String s = (g == Math.rint(g)) ? String.valueOf((long) g) : String.format(Locale.ROOT, "%.1f", g);
            return s + " GB";
        }
        return mb + " MB";
    }

    static double clamp(double v, double lo, double hi) {
        return Math.max(lo, Math.min(hi, v));
    }

    static List<String> paths(List<Object> files) {
        List<String> rels = new ArrayList<>();
        for (Object fo : files) rels.add(str(obj(fo), "path"));
        return rels;
    }

    static boolean allExist(File dir, List<String> rels) {
        if (!dir.isDirectory() || rels.isEmpty()) return false;
        for (String rel : rels) {
            if (rel == null || rel.isEmpty()) continue;
            if (!new File(dir, rel).isFile()) return false;
        }
        return true;
    }

    static void deleteRecursively(File f) throws IOException {
        if (f == null || !f.exists()) return;
        Files.walkFileTree(f.toPath(), new SimpleFileVisitor<Path>() {
            @Override
            public FileVisitResult visitFile(Path file, BasicFileAttributes attrs) throws IOException {
                Files.deleteIfExists(file);
                return FileVisitResult.CONTINUE;
            }

            @Override
            public FileVisitResult postVisitDirectory(Path dir, IOException exc) throws IOException {
                Files.deleteIfExists(dir);
                return FileVisitResult.CONTINUE;
            }
        });
    }

    static Map<String, Object> readCatalog(String path) throws IOException {
        String txt = Files.readString(Paths.get(path), StandardCharsets.UTF_8);
        return obj(new JP(txt).parse());
    }

    @SuppressWarnings("unchecked")
    static Map<String, Object> obj(Object o) { return (Map<String, Object>) o; }

    @SuppressWarnings("unchecked")
    static List<Object> list(Object o) { return o instanceof List ? (List<Object>) o : Collections.emptyList(); }

    static String str(Map<String, Object> m, String k) {
        Object v = m.get(k);
        return v == null ? "" : String.valueOf(v);
    }

    static long lng(Map<String, Object> m, String k, long def) {
        Object v = m.get(k);
        return v instanceof Number n ? n.longValue() : def;
    }

    static String errJson(String msg) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("type", "error");
        m.put("error", msg);
        return toJson(m);
    }

    static String toJson(Object o) {
        StringBuilder sb = new StringBuilder();
        writeJson(o, sb);
        return sb.toString();
    }

    static void writeJson(Object o, StringBuilder sb) {
        if (o == null) { sb.append("null"); return; }
        if (o instanceof String s) { sb.append(quote(s)); return; }
        if (o instanceof Boolean b) { sb.append(b); return; }
        if (o instanceof Number n) {
            if (n instanceof Double || n instanceof Float) {
                double d = n.doubleValue();
                if (d == Math.rint(d) && !Double.isInfinite(d)) sb.append((long) d);
                else sb.append(d);
            } else sb.append(n.longValue());
            return;
        }
        if (o instanceof Map<?, ?> m) {
            sb.append('{');
            boolean first = true;
            for (Map.Entry<?, ?> e : m.entrySet()) {
                if (!first) sb.append(',');
                first = false;
                sb.append(quote(String.valueOf(e.getKey()))).append(':');
                writeJson(e.getValue(), sb);
            }
            sb.append('}');
            return;
        }
        if (o instanceof Collection<?> c) {
            sb.append('[');
            boolean first = true;
            for (Object e : c) {
                if (!first) sb.append(',');
                first = false;
                writeJson(e, sb);
            }
            sb.append(']');
            return;
        }
        sb.append(quote(String.valueOf(o)));
    }

    static String quote(String s) {
        StringBuilder sb = new StringBuilder("\"");
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '\\' -> sb.append("\\\\");
                case '"' -> sb.append("\\\"");
                case '\n' -> sb.append("\\n");
                case '\r' -> sb.append("\\r");
                case '\t' -> sb.append("\\t");
                default -> {
                    if (c < 0x20) sb.append(String.format("\\u%04x", (int) c));
                    else sb.append(c);
                }
            }
        }
        sb.append('"');
        return sb.toString();
    }

    // 极简 JSON 解析器（仅解析 catalog 用）
    static final class JP {
        final String s;
        int i = 0;

        JP(String s) { this.s = s; }

        void ws() { while (i < s.length() && Character.isWhitespace(s.charAt(i))) i++; }

        Object parse() {
            ws();
            char c = s.charAt(i);
            if (c == '{') return obj();
            if (c == '[') return arr();
            if (c == '"') return str();
            if (c == 't') { i += 4; return Boolean.TRUE; }
            if (c == 'f') { i += 5; return Boolean.FALSE; }
            if (c == 'n') { i += 4; return null; }
            return num();
        }

        Map<String, Object> obj() {
            Map<String, Object> m = new LinkedHashMap<>();
            i++;
            ws();
            if (s.charAt(i) == '}') { i++; return m; }
            while (true) {
                ws();
                String k = str();
                ws();
                i++; // :
                Object v = parse();
                m.put(k, v);
                ws();
                if (s.charAt(i++) == '}') break;
            }
            return m;
        }

        List<Object> arr() {
            List<Object> l = new ArrayList<>();
            i++;
            ws();
            if (s.charAt(i) == ']') { i++; return l; }
            while (true) {
                l.add(parse());
                ws();
                if (s.charAt(i++) == ']') break;
            }
            return l;
        }

        String str() {
            StringBuilder sb = new StringBuilder();
            i++;
            while (true) {
                char c = s.charAt(i++);
                if (c == '"') break;
                if (c == '\\') {
                    char e = s.charAt(i++);
                    switch (e) {
                        case 'n' -> sb.append('\n');
                        case 't' -> sb.append('\t');
                        case 'r' -> sb.append('\r');
                        case 'b' -> sb.append('\b');
                        case 'f' -> sb.append('\f');
                        case 'u' -> { sb.append((char) Integer.parseInt(s.substring(i, i + 4), 16)); i += 4; }
                        default -> sb.append(e);
                    }
                } else sb.append(c);
            }
            return sb.toString();
        }

        Object num() {
            int st = i;
            while (i < s.length() && "+-0123456789.eE".indexOf(s.charAt(i)) >= 0) i++;
            String t = s.substring(st, i);
            if (t.contains(".") || t.contains("e") || t.contains("E")) return Double.parseDouble(t);
            return Long.parseLong(t);
        }
    }
}
