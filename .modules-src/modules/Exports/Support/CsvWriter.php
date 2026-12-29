<?php

declare(strict_types=1);

namespace Modules\Exports\Support;

use BackedEnum;
use DateTimeImmutable;
use DateTimeInterface;
use DateTimeZone;
use RuntimeException;

/**
 * Native CSV — no dependency, constant memory. A UTF-8 BOM is written first so
 * Excel opens accented characters correctly instead of mojibake.
 */
class CsvWriter implements RowWriter
{
    /** @var resource|null */
    private $handle = null;

    public static function extension(): string
    {
        return 'csv';
    }

    /** @param  array<int, string>  $headers */
    public function open(string $path, array $headers): void
    {
        $handle = fopen($path, 'w');

        if ($handle === false) {
            throw new RuntimeException("Unable to open [{$path}] for writing.");
        }

        $this->handle = $handle;
        fwrite($this->handle, "\xEF\xBB\xBF");
        $this->write($headers);
    }

    /** @param  array<int, mixed>  $row */
    public function write(array $row): void
    {
        if ($this->handle === null) {
            throw new RuntimeException('Writer is not open.');
        }

        fputcsv($this->handle, array_map(fn (mixed $v): string => $this->text($v), $row));
    }

    public function close(): void
    {
        if ($this->handle !== null) {
            fclose($this->handle);
            $this->handle = null;
        }
    }

    /**
     * One cell as spreadsheet text. A date went through json_encode(), so the
     * cell held a quoted JSON string ("2026-12-29T00:13:50.000000Z" in literal
     * quotes, tripled by the CSV escaping). Dates are written in the app's time
     * zone, which is the only one the server knows.
     */
    private function text(mixed $v): string
    {
        return match (true) {
            $v === null                     => '',
            $v instanceof DateTimeInterface => DateTimeImmutable::createFromInterface($v)->setTimezone(new DateTimeZone(config('app.timezone')))->format('Y-m-d H:i:s'),
            $v instanceof BackedEnum        => (string) $v->value,
            is_scalar($v)                   => (string) $v,
            default                         => (string) json_encode($v),
        };
    }
}
