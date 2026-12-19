import os
import subprocess
import yt_dlp
from pydub import AudioSegment

DOWNLOAD_DIR = 'downloades'
os.makedirs(DOWNLOAD_DIR,exist_ok = True)

def download_youtube_audio(url: str) -> str:
    """Download YouTube audio as WAV, trying multiple player clients and optional cookies/proxy."""
    output_path = os.path.join(DOWNLOAD_DIR, "%(title)s [%(id)s].%(ext)s")
    base_opts = {
        "format": "bestaudio*/best",
        "outtmpl": output_path,
        "js_runtimes": {"node": {}},
        "remote_components": ["ejs:github"],
        "noplaylist": True,
        "cachedir": False,
        "retries": 1,
        "socket_timeout": 15,
        "postprocessors": [
            {
                "key": "FFmpegExtractAudio",
                "preferredcodec": "wav",
                "preferredquality": "192",
            }
        ],
        "quiet": True,
    }

    cookies_file = os.getenv("YTDLP_COOKIES_FILE") or (
        "cookies.txt" if os.path.isfile("cookies.txt") else None
    )
    if cookies_file and os.path.isfile(cookies_file):
        base_opts["cookiefile"] = cookies_file

    proxy = os.getenv("YTDLP_PROXY")
    if proxy:
        base_opts["proxy"] = proxy

    strategies = [
        {},
        {"extractor_args": {"youtube": {"player_client": ["tv", "android_vr", "ios"]}}},
        {"format": "best", "extractor_args": {"youtube": {"player_client": ["android", "ios", "web_embedded"]}}},
        {"format": "best", "extractor_args": {"youtube": {"player_client": ["mweb", "web"]}}},
    ]

    last_exc: Exception | None = None
    for overrides in strategies:
        opts = {**base_opts, **overrides}
        try:
            with yt_dlp.YoutubeDL(opts) as ydl:
                info = ydl.extract_info(url, download=True)
                raw_filename = ydl.prepare_filename(info)
                return os.path.splitext(raw_filename)[0] + ".wav"
        except Exception as exc:
            last_exc = exc

    raise RuntimeError(
        f"YouTube blocked audio download from this server IP ({last_exc}). "
        "Please upload the MP4/MP3/WAV file directly using 'Attach MP4 or audio'."
    ) from last_exc



def convert_to_wav(input_path: str) -> str:
    """Convert any audio/video file to 16kHz mono WAV using ffmpeg with minimal RAM."""
    output_path = os.path.splitext(input_path)[0] + "_converted.wav"
    subprocess.run(
        ["ffmpeg", "-y", "-i", input_path, "-vn", "-ac", "1", "-ar", "16000", output_path],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.PIPE,
    )
    return output_path



def chunk_audio(wav_path : str , chunk_minutes : int = 10) -> list:
    audio = AudioSegment.from_wav(wav_path)
    chunk_ms = chunk_minutes * 60 * 1000 

    chunks = []

    for i, start in enumerate(range(0,len(audio),chunk_ms)):
        chunk = audio[start : start + chunk_ms]
        chunk_path = f"{wav_path}_chunk_{i}.wav"
        chunk.export(chunk_path , format = "wav")

        chunks.append(chunk_path)
    
    return chunks

def process_input(source: str) -> list:
    if source.startswith("http://") or source.startswith("https://"):
        print("Detected YouTube URL. Downloading audio...")
        wav_path = download_youtube_audio(source)
    else:
        print("Detected local file. Converting to WAV...")
        wav_path = convert_to_wav(source)

    print("Chunking audio...")
    chunks = chunk_audio(wav_path)
    print(f"Audio ready — {len(chunks)} chunk(s) created.")
    return chunks


