import re

GOVERNORATES = {
    "cairo": ("القاهرة", "Cairo"),
    "giza": ("الجيزة", "Giza"),
    "alexandria": ("الإسكندرية", "Alexandria"),
    "qalyubia": ("القليوبية", "Qalyubia"),
    "sharqia": ("الشرقية", "Sharqia"),
    "dakahlia": ("الدقهلية", "Dakahlia"),
    "gharbia": ("الغربية", "Gharbia"),
    "monufia": ("المنوفية", "Monufia"),
    "beheira": ("البحيرة", "Beheira"),
    "kafr_el_sheikh": ("كفر الشيخ", "Kafr El Sheikh"),
    "damietta": ("دمياط", "Damietta"),
    "port_said": ("بورسعيد", "Port Said"),
    "ismailia": ("الإسماعيلية", "Ismailia"),
    "suez": ("السويس", "Suez"),
    "fayoum": ("الفيوم", "Fayoum"),
    "beni_suef": ("بني سويف", "Beni Suef"),
    "minya": ("المنيا", "Minya"),
    "asyut": ("أسيوط", "Asyut"),
    "sohag": ("سوهاج", "Sohag"),
    "qena": ("قنا", "Qena"),
    "luxor": ("الأقصر", "Luxor"),
    "aswan": ("أسوان", "Aswan"),
    "red_sea": ("البحر الأحمر", "Red Sea"),
    "new_valley": ("الوادي الجديد", "New Valley"),
    "matrouh": ("مطروح", "Matrouh"),
    "north_sinai": ("شمال سيناء", "North Sinai"),
    "south_sinai": ("جنوب سيناء", "South Sinai"),
}

_ARABIC_DIGITS = str.maketrans("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹", "01234567890123456789")


def normalize_mobile(raw: str) -> str | None:
    """Turn any common way of writing an Egyptian mobile into 01XXXXXXXXX."""
    digits = re.sub(r"\D", "", raw.translate(_ARABIC_DIGITS))
    digits = digits.removeprefix("00")
    if digits.startswith("20"):
        digits = "0" + digits.removeprefix("20").removeprefix("0")
    return digits if re.fullmatch(r"01[0125]\d{8}", digits) else None
