<?php

declare(strict_types=1);

return [
    // How long a link to a file (an image on a page, a "View file" link) keeps
    // working. The page asks for a new one before this runs out, so a shorter
    // time costs extra requests, never a broken image. At least 1.
    'link_minutes' => (int) env('FILES_LINK_MINUTES', 30),
];
