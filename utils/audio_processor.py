import yt_dlp
from pydub import AudioSegment
import os
import shutil

DOWNLOAD_DIR = 'downloades'
os.makedirs(DOWNLOAD_DIR,exist_ok = True)

class _SilentLogger:
    def debug(self, msg):
        pass

    def warning(self, msg):
        pass

    def error(self, msg):
        pass


def download_youtube_audio(url: str, work_dir: str | None = None) -> str:
    target_dir = work_dir or DOWNLOAD_DIR
    os.makedirs(target_dir, exist_ok=True)
    output_path = os.path.join(target_dir, "%(title)s.%(ext)s")
    base_opts = {
        "outtmpl": output_path,
        "noplaylist": True,
        "overwrites": True,
        "retries": 3,
        "fragment_retries": 3,
        "extractor_retries": 3,
        "postprocessors": [
            {
                "key": "FFmpegExtractAudio",
                "preferredcodec": "wav",
                "preferredquality": "192",
            }
        ],
        "quiet": True,
        "no_warnings": True,
        "logger": _SilentLogger(),
    }
    node_path = shutil.which("node")
    if node_path:
        base_opts["js_runtimes"] = {"node": {"path": node_path}}

    cookies_file = os.getenv("YTDLP_COOKIES_FILE", "").strip()
    if cookies_file and os.path.isfile(cookies_file):
        # Copy into the writable job directory so yt-dlp does not fail on read-only secret mounts.
        writable_cookies = os.path.join(target_dir, "yt_cookies.txt")
        shutil.copyfile(cookies_file, writable_cookies)
        base_opts["cookiefile"] = writable_cookies

    proxy_url = os.getenv("YTDLP_PROXY", "").strip()
    if proxy_url:
        base_opts["proxy"] = proxy_url

    # YouTube frequently returns HTTP 403 on default webm/bestaudio formats;
    # prefer m4a/HLS first, then fall back across alternative player clients.
    attempts = [
        ("m4a audio (140)", {"format": "bestaudio[ext=m4a]/140/bestaudio/best"}),
        ("HLS audio (m3u8)", {"format": "bestaudio[protocol*=m3u8]/bestaudio/best"}),
        ("mweb client", {"format": "bestaudio/best", "extractor_args": {"youtube": {"player_client": ["mweb"]}}}),
        ("android_vr client", {"format": "bestaudio/best", "extractor_args": {"youtube": {"player_client": ["android_vr"]}}}),
        ("web_embedded client", {"format": "bestaudio/best", "extractor_args": {"youtube": {"player_client": ["web_embedded"]}}}),
        ("default bestaudio", {"format": "bestaudio/best"}),
    ]

    last_err = None
    for idx, (label, override) in enumerate(attempts):
        opts = {**base_opts, **override}
        try:
            with yt_dlp.YoutubeDL(opts) as ydl:
                if idx > 0:
                    print(f"Retrying download with fallback: {label}...")
                    ydl.cache.remove()
                info = ydl.extract_info(url, download=True)
                base, _ = os.path.splitext(ydl.prepare_filename(info))
                return base + ".wav"
        except yt_dlp.utils.DownloadError as err:
            last_err = err
            err_msg = str(err)
            if any(k in err_msg for k in ("403", "Forbidden", "Requested format is not available")):
                continue
            raise

    raise RuntimeError(f"All YouTube download strategies failed for {url}: {last_err}") from last_err



def convert_to_wav(input_path: str, work_dir: str | None = None) -> str:
    """Convert any audio/video file to WAV format using pydub."""
    base_name = os.path.splitext(os.path.basename(input_path))[0] + "_converted.wav"
    if work_dir:
        os.makedirs(work_dir, exist_ok=True)
        output_path = os.path.join(work_dir, base_name)
    else:
        output_path = os.path.splitext(input_path)[0] + "_converted.wav"
    audio = AudioSegment.from_file(input_path)
    audio = audio.set_channels(1).set_frame_rate(16000) #16khz
    audio.export(output_path, format="wav")
    return output_path



def chunk_audio(wav_path: str, chunk_minutes: int = 10, work_dir: str | None = None) -> list:
    audio = AudioSegment.from_wav(wav_path)
    chunk_ms = chunk_minutes * 60 * 1000

    chunks = []
    if work_dir:
        os.makedirs(work_dir, exist_ok=True)
        base_prefix = os.path.join(work_dir, os.path.basename(wav_path))
    else:
        base_prefix = wav_path

    for i, start in enumerate(range(0, len(audio), chunk_ms)):
        chunk = audio[start : start + chunk_ms]
        chunk_path = f"{base_prefix}_chunk_{i}.wav"
        chunk.export(chunk_path, format="wav")

        chunks.append(chunk_path)

    return chunks

def process_input(source: str, work_dir: str | None = None) -> list:
    if source.startswith("http://") or source.startswith("https://"):
        print("Detected YouTube URL. Downloading audio...")
        wav_path = download_youtube_audio(source, work_dir=work_dir)
    else:
        print("Detected local file. Converting to WAV...")
        wav_path = convert_to_wav(source, work_dir=work_dir)

    print("Chunking audio...")
    chunks = chunk_audio(wav_path, work_dir=work_dir)
    print(f"Audio ready — {len(chunks)} chunk(s) created.")
    return chunks


