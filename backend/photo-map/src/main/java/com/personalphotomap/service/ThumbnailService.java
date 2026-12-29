package com.personalphotomap.service;

import net.coobird.thumbnailator.Thumbnails;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.ImageInputStream;
import java.awt.image.BufferedImage;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.Iterator;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.Semaphore;

/**
 * Downscaled copies of stored images, made the first time they are asked for
 * and kept on disk under {uploadDir}/thumbs/{size}/.
 *
 * Generating lazily covers photos uploaded before thumbnails existed. One image
 * is decoded at a time, so a gallery asking for dozens at once cannot exhaust
 * the small production heap.
 */
@Service
public class ThumbnailService {

    private static final Logger logger = LoggerFactory.getLogger(ThumbnailService.class);

    /** Size name (as used in /size/{size}) to longest edge in pixels. */
    public static final Map<String, Integer> SIZES = Map.of(
            "thumb", 400,
            "medium", 800);

    private static final float QUALITY = 0.8f;
    private static final String THUMBS_DIR = "thumbs";

    private final Semaphore generation = new Semaphore(1);

    @Value("${app.upload.dir:uploads/}")
    private String uploadDir;

    /**
     * The file to serve for a size of a stored image: its thumbnail, created if
     * needed. Empty when the original should be served instead (unknown size,
     * image already that small, or a format that cannot be decoded).
     */
    public Optional<Path> resolve(Path original, String size) {
        Integer maxDim = SIZES.get(size);
        if (maxDim == null) {
            return Optional.empty();
        }

        Path target = thumbPath(original.getFileName().toString(), size);
        if (Files.exists(target)) {
            return Optional.of(target);
        }

        try {
            generation.acquire();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return Optional.empty();
        }
        try {
            // Another request may have made it while this one waited.
            if (Files.exists(target)) {
                return Optional.of(target);
            }
            int[] dims = readDimensions(original);
            if (dims == null) {
                return Optional.empty();
            }
            if (Math.max(dims[0], dims[1]) <= maxDim) {
                return Optional.empty();
            }

            Files.createDirectories(target.getParent());
            Path tmp = Files.createTempFile(target.getParent(), "gen-", ".jpg");
            try {
                // Thumbnailator applies the EXIF orientation, so the result is upright.
                Thumbnails.of(original.toFile())
                        .size(maxDim, maxDim)
                        .imageType(BufferedImage.TYPE_INT_RGB)
                        .outputFormat("jpg")
                        .outputQuality(QUALITY)
                        .toFile(tmp.toFile());
                Files.move(tmp, target, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
            } finally {
                Files.deleteIfExists(tmp);
            }
            logger.info("🖼️ Thumbnail created: {} ({}px, {}KB)", target.getFileName(), maxDim, Files.size(target) / 1024);
            return Optional.of(target);
        } catch (Exception e) {
            logger.warn("⚠️ Could not create {} thumbnail for {}: {}", size, original.getFileName(), e.getMessage());
            return Optional.empty();
        } finally {
            generation.release();
        }
    }

    /** Removes every thumbnail of a stored image. */
    public void deleteThumbnails(String fileName) {
        for (String size : SIZES.keySet()) {
            try {
                Files.deleteIfExists(thumbPath(fileName, size));
            } catch (IOException e) {
                logger.warn("Could not delete {} thumbnail for {}: {}", size, fileName, e.getMessage());
            }
        }
    }

    private Path thumbPath(String fileName, String size) {
        int dot = fileName.lastIndexOf('.');
        String base = dot > 0 ? fileName.substring(0, dot) : fileName;
        return Paths.get(uploadDir, THUMBS_DIR, size, base + ".jpg");
    }

    /** Width and height from the image header, without decoding pixels; null if unreadable. */
    private int[] readDimensions(Path file) throws IOException {
        try (ImageInputStream in = ImageIO.createImageInputStream(file.toFile())) {
            if (in == null) {
                return null;
            }
            Iterator<ImageReader> readers = ImageIO.getImageReaders(in);
            if (!readers.hasNext()) {
                return null;
            }
            ImageReader reader = readers.next();
            try {
                reader.setInput(in, true, true);
                return new int[] { reader.getWidth(0), reader.getHeight(0) };
            } finally {
                reader.dispose();
            }
        }
    }
}
