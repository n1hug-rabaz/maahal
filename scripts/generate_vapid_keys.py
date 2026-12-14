"""יוצר מפתחות VAPID وسود שולח ההתראות, ומוסיפם ל-.env.local.

המפתחות אינם מודפסים לשום מקום — נכתבים ישירות לקובץ הסביבה.
"""
import base64
import json
import secrets
from pathlib import Path

from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives import serialization

ENV = Path('/home/david/maal/.env.local')

private_key = ec.generate_private_key(ec.SECP256R1())
numbers = private_key.private_numbers()
public_numbers = private_key.public_key().public_numbers()


def b64url(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).decode().rstrip('=')


private_b64 = b64url(numbers.private_value.to_bytes(32, 'big'))
public_raw = b'\x04' + public_numbers.x.to_bytes(32, 'big') + public_numbers.y.to_bytes(32, 'big')
public_b64 = b64url(public_raw)
push_secret = secrets.token_urlsafe(32)

lines = [l for l in ENV.read_text().splitlines() if l.strip()]
keep = [l for l in lines if not l.startswith((
    'NEXT_PUBLIC_VAPID_PUBLIC_KEY=', 'VAPID_PRIVATE_KEY=', 'VAPID_SUBJECT=', 'PUSH_SECRET='))]

keep += [
    '',
    '# התראות דפדפן (Web Push)',
    f'NEXT_PUBLIC_VAPID_PUBLIC_KEY={public_b64}',
    f'VAPID_PRIVATE_KEY={private_b64}',
    'VAPID_SUBJECT=mailto:smcs.projects.x@gmail.com',
    f'PUSH_SECRET={push_secret}',
]
ENV.write_text('\n'.join(keep) + '\n')

print('נכתבו ל-.env.local:')
print('  NEXT_PUBLIC_VAPID_PUBLIC_KEY (אורך', len(public_b64), ')')
print('  VAPID_PRIVATE_KEY (אורך', len(private_b64), ')')
print('  PUSH_SECRET (אורך', len(push_secret), ')')
print('VAPID ציבורי תקין:', public_b64[:6], '...', public_b64[-4:])
